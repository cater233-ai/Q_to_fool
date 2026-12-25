pub(crate) mod catalog;
pub(crate) mod model;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior};
use serde::Serialize;
use std::{path::Path, sync::Mutex};

#[derive(Serialize)]
pub(crate) struct Snapshot {
    pub data: Option<String>,
    pub revision: i64,
}

pub(crate) struct Store(Mutex<Connection>);

impl Store {
    pub(crate) fn open(path: &Path) -> rusqlite::Result<Self> {
        let mut conn = Connection::open(path)?;
        conn.pragma_update(None, "foreign_keys", true)?;
        conn.busy_timeout(std::time::Duration::from_secs(1))?;
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS app(name TEXT PRIMARY KEY,value TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0)",
        )?;
        if !tx.column_exists(None, "app", "revision")? {
            tx.execute_batch("ALTER TABLE app ADD COLUMN revision INTEGER NOT NULL DEFAULT 0")?;
        }
        catalog::initialize(&tx)?;
        tx.commit()?;
        Ok(Self(Mutex::new(conn)))
    }

    pub(crate) fn read(&self, name: &str) -> Result<Option<String>, String> {
        self.0
            .lock()
            .map_err(|_| "存储不可用")?
            .query_row("SELECT value FROM app WHERE name=?1", [name], |row| {
                row.get(0)
            })
            .optional()
            .map_err(|_| "读取本机数据失败".into())
    }
    pub(crate) fn workspace(&self, name: &str) -> Result<Snapshot, String> {
        let conn = self.0.lock().map_err(|_| "存储不可用")?;
        let row = conn
            .query_row(
                "SELECT value,revision FROM app WHERE name=?1",
                [name],
                |row| {
                    Ok(Snapshot {
                        data: Some(row.get(0)?),
                        revision: row.get(1)?,
                    })
                },
            )
            .optional()
            .map_err(|_| "读取工作区失败")?;
        Ok(row.unwrap_or(Snapshot {
            data: None,
            revision: 0,
        }))
    }

    // 返回 None 表示快照已过期，调用方必须保留本地修改，不得自动覆盖。
    pub(crate) fn save_workspace(
        &self,
        name: &str,
        data: &str,
        revision: i64,
    ) -> Result<Option<i64>, String> {
        let conn = self.0.lock().map_err(|_| "存储不可用")?;
        let changed = conn
            .execute(
                "INSERT INTO app(name,value,revision)
             SELECT ?3,?1,?2+1 WHERE ?2=0 OR EXISTS(SELECT 1 FROM app WHERE name=?3)
             ON CONFLICT(name) DO UPDATE SET value=excluded.value,revision=excluded.revision
             WHERE app.revision=?2",
                (data, revision, name),
            )
            .map_err(|_| "保存本机数据失败")?;
        Ok((changed == 1).then_some(revision + 1))
    }

    pub(crate) fn write_profile(&self, value: &str) -> Result<(), String> {
        self.write_setting("profile", value)
    }

    pub(crate) fn write_setting(&self, name: &str, value: &str) -> Result<(), String> {
        self.0
            .lock()
            .map_err(|_| "存储不可用")?
            .execute(
                "INSERT INTO app(name,value) VALUES(?1,?2)
                 ON CONFLICT(name) DO UPDATE SET value=excluded.value",
                [name, value],
            )
            .map(|_| ())
            .map_err(|_| "保存本机配置失败".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrate_existing_database_and_reject_stale_connections() {
        let path = std::env::temp_dir().join(format!(
            "qtf-migration-{}-{}.sqlite3",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        {
            Connection::open(&path)
                .unwrap()
                .execute_batch(
                    "CREATE TABLE app(name TEXT PRIMARY KEY,value TEXT NOT NULL);
                 INSERT INTO app VALUES('workspace','legacy'),('profile','config');",
                )
                .unwrap();
            let a = Store::open(&path).unwrap();
            let b = Store::open(&path).unwrap();
            let old = b.workspace("workspace").unwrap();
            assert_eq!(old.data.as_deref(), Some("legacy"));
            assert_eq!(
                a.save_workspace("workspace", "new", old.revision).unwrap(),
                Some(1)
            );
            assert_eq!(
                b.save_workspace("workspace", "stale", old.revision)
                    .unwrap(),
                None
            );
            assert_eq!(
                b.workspace("workspace").unwrap().data.as_deref(),
                Some("new")
            );
            assert_eq!(b.read("profile").unwrap().as_deref(), Some("config"));
        }
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn workspace_and_profile_have_independent_values() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        assert_eq!(db.read("workspace").unwrap(), None);
        assert_eq!(db.save_workspace("workspace", "first", 0).unwrap(), Some(1));
        db.write_profile("profile-data").unwrap();
        assert_eq!(
            db.save_workspace("workspace", "second", 1).unwrap(),
            Some(2)
        );
        assert_eq!(db.save_workspace("workspace", "stale", 1).unwrap(), None);
        assert_eq!(db.read("workspace").unwrap().as_deref(), Some("second"));
        assert_eq!(db.read("profile").unwrap().as_deref(), Some("profile-data"));
    }
}

use rusqlite::{Connection, OptionalExtension};
use std::{path::Path, sync::Mutex};

pub(crate) struct Store(Mutex<Connection>);

impl Store {
    pub(crate) fn open(path: &Path) -> rusqlite::Result<Self> {
        let conn = Connection::open(path)?;
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS app(name TEXT PRIMARY KEY,value TEXT NOT NULL)",
        )?;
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
    pub(crate) fn write(&self, name: &str, value: &str) -> Result<(), String> {
        self.0
            .lock()
            .map_err(|_| "存储不可用")?
            .execute(
                "INSERT OR REPLACE INTO app(name,value) VALUES(?1,?2)",
                [name, value],
            )
            .map(|_| ())
            .map_err(|_| "保存本机数据失败".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn workspace_and_profile_have_independent_values() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        assert_eq!(db.read("workspace").unwrap(), None);
        db.write("workspace", "first").unwrap();
        db.write("profile", "profile-data").unwrap();
        db.write("workspace", "second").unwrap();
        assert_eq!(db.read("workspace").unwrap().as_deref(), Some("second"));
        assert_eq!(db.read("profile").unwrap().as_deref(), Some("profile-data"));
    }
}

use super::Connection;
use crate::database::model::{Document, Progress, SEED};
use sqlx_core::{
    any::{driver::install_drivers, AnyPool, AnyPoolOptions},
    percent_encoding::{utf8_percent_encode, NON_ALPHANUMERIC},
    query::query,
    row::Row,
};
use std::{sync::Once, time::Duration};

pub struct Direct {
    pool: AnyPool,
    mysql: bool,
}

fn address(cfg: &Connection, password: &str) -> Result<String, String> {
    if !matches!(cfg.kind.as_str(), "mysql" | "postgres") {
        return Err("不支持此数据库协议".into());
    }
    if cfg.username.trim().is_empty() || password.is_empty() {
        return Err("请填写数据库账号和密码。".into());
    }
    let mysql = cfg.kind == "mysql";
    let host = cfg.host.trim();
    if host.is_empty()
        || !host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        || cfg.port == 0
        || cfg.database.trim().is_empty()
        || matches!(cfg.database.as_str(), "." | "..")
    {
        return Err("请检查主机名、端口和数据库名。主机名不带协议或端口。".into());
    }
    let local = matches!(host, "localhost" | "127.0.0.1");
    let mode = match (mysql, local) {
        (true, false) => "verify_identity",
        (false, false) => "verify-full",
        (true, true) => "preferred",
        (false, true) => "prefer",
    };
    let encode = |s: &str| utf8_percent_encode(s, NON_ALPHANUMERIC).to_string();
    Ok(format!(
        "{}://{}:{}@{}:{}/{}?sslmode={}",
        cfg.kind,
        encode(&cfg.username),
        encode(password),
        host,
        cfg.port,
        encode(&cfg.database),
        mode
    ))
}
impl Direct {
    pub async fn open(cfg: &Connection, password: &str) -> Result<Self, String> {
        static DRIVERS: Once = Once::new();
        DRIVERS.call_once(|| {
            install_drivers(&[sqlx_mysql::any::DRIVER, sqlx_postgres::any::DRIVER])
                .expect("SQL drivers")
        });
        let pool = AnyPoolOptions::new()
            .max_connections(2)
            .acquire_timeout(Duration::from_secs(8))
            .connect(&address(cfg, password)?)
            .await
            .map_err(|_| "连接失败，请检查主机、端口、数据库、账号密码及 TLS 证书。")?;
        Ok(Self {
            pool,
            mysql: cfg.kind == "mysql",
        })
    }
    // 两种驱动的参数占位符不同，查询值均通过 bind 传入。
    fn sql<'a>(&self, mysql: &'a str, pg: &'a str) -> &'a str {
        if self.mysql {
            mysql
        } else {
            pg
        }
    }
    pub async fn prepare(&self) -> Result<(), String> {
        let body = if self.mysql {
            "LONGTEXT CHARACTER SET utf8mb4"
        } else {
            "TEXT"
        };
        let schema = format!(
            "CREATE TABLE IF NOT EXISTS qtf_documents (
            doc_key VARCHAR(24) PRIMARY KEY,
            revision BIGINT NOT NULL,
            body {body} NOT NULL
        )"
        );
        query(&schema)
            .execute(&self.pool)
            .await
            .map_err(|_| "无法初始化，请检查建表权限。")?;
        let insert = self.sql(
            "INSERT INTO qtf_documents(doc_key,revision,body) VALUES(?,1,?) ON DUPLICATE KEY UPDATE revision=revision",
            "INSERT INTO qtf_documents(doc_key,revision,body) VALUES($1,1,$2) ON CONFLICT(doc_key) DO NOTHING",
        );
        for (key, value) in [
            ("catalog", SEED.to_string()),
            (
                "progress",
                serde_json::to_string(&Progress::default()).unwrap(),
            ),
        ] {
            query(insert)
                .bind(key)
                .bind(value)
                .execute(&self.pool)
                .await
                .map_err(|_| "无法初始化远程数据，请检查写入权限。")?;
        }
        Ok(())
    }
    pub async fn read(&self, key: &str) -> Result<Document, String> {
        let row = query(self.sql(
            "SELECT revision,body FROM qtf_documents WHERE doc_key=?",
            "SELECT revision,body FROM qtf_documents WHERE doc_key=$1",
        ))
        .bind(key)
        .fetch_one(&self.pool)
        .await
        .map_err(|_| "读取远程数据失败")?;
        Ok(Document {
            revision: row.try_get(0).map_err(|_| "版本格式错误")?,
            // SQLx Any 将 MySQL 的 LONGTEXT 映射为字节串。
            body: if self.mysql {
                let bytes: Vec<u8> = row.try_get(1).map_err(|_| "远程数据格式错误")?;
                String::from_utf8(bytes).map_err(|_| "题库编码应为 UTF-8")?
            } else {
                row.try_get(1).map_err(|_| "远程数据格式错误")?
            },
        })
    }
    pub async fn write(&self, key: &str, doc: &Document) -> Result<bool, String> {
        query(self.sql(
            "UPDATE qtf_documents SET body=?,revision=revision+1 WHERE doc_key=? AND revision=?",
            "UPDATE qtf_documents SET body=$1,revision=revision+1 WHERE doc_key=$2 AND revision=$3",
        ))
        .bind(&doc.body)
        .bind(key)
        .bind(doc.revision)
        .execute(&self.pool)
        .await
        .map(|r| r.rows_affected() == 1)
        .map_err(|_| "远程保存失败".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remote_protocols_require_verified_tls_and_escape_credentials() {
        let mut cfg = Connection {
            kind: "mysql".into(),
            host: "db.example".into(),
            port: 3306,
            database: "study".into(),
            username: "user@example".into(),
        };
        let url = address(&cfg, "a%/b?#").unwrap();
        assert!(url.ends_with("sslmode=verify_identity"));
        assert!(url.contains("user%40example:a%25%2Fb%3F%23@"));
        cfg.kind = "postgres".into();
        assert!(address(&cfg, "test")
            .unwrap()
            .ends_with("sslmode=verify-full"));
        cfg.host = "db.example?sslmode=disable".into();
        assert!(address(&cfg, "test").is_err());
        cfg.host = "localhost".into();
        cfg.kind = "unsupported".into();
        assert!(address(&cfg, "test").is_err());
    }
}

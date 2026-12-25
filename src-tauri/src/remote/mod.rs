mod direct;
use crate::database::model::{Catalog, Document, Progress};
pub use direct::Direct;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tokio::sync::Mutex;

#[derive(Clone, Serialize, Deserialize, PartialEq)]
pub struct Connection {
    pub kind: String,
    pub host: String,
    pub port: u16,
    pub database: String,
    pub username: String,
}
#[derive(Default)]
pub struct Runtime(pub Mutex<Option<Remote>>);

pub struct Remote {
    backend: Direct,
    pub config: Connection,
    pub catalog: Catalog,
    pub progress: Progress,
    catalog_version: i64,
    progress_version: i64,
}

impl Remote {
    pub fn workspace_key(&self) -> String {
        format!("workspace:{}", serde_json::to_string(&self.config).unwrap())
    }
    pub async fn load(config: Connection, password: &str) -> Result<Self, String> {
        let backend = Direct::open(&config, password).await?;
        backend.prepare().await?;
        let (catalog, catalog_version, progress, progress_version) = Self::fetch(&backend).await?;
        Ok(Self {
            backend,
            config,
            catalog,
            progress,
            catalog_version,
            progress_version,
        })
    }
    async fn fetch(db: &Direct) -> Result<(Catalog, i64, Progress, i64), String> {
        let c = db.read("catalog").await?;
        let p = db.read("progress").await?;
        let catalog: Catalog = serde_json::from_str(&c.body).map_err(|_| "远程题库格式错误")?;
        if !catalog.valid() {
            return Err("远程题库含无效编号或重复题目".into());
        }
        let progress = serde_json::from_str(&p.body).map_err(|_| "学习记录格式错误")?;
        Ok((catalog, c.revision, progress, p.revision))
    }
    pub async fn refresh(&mut self) -> Result<(), String> {
        (
            self.catalog,
            self.catalog_version,
            self.progress,
            self.progress_version,
        ) = Self::fetch(&self.backend).await?;
        Ok(())
    }
    pub async fn save_catalog(&mut self, catalog: Catalog) -> Result<(), String> {
        if !catalog.valid() {
            return Err("请检查题库名称、介绍或题号。".into());
        }
        let doc = Document {
            revision: self.catalog_version,
            body: serde_json::to_string(&catalog).map_err(|_| "题库格式错误")?,
        };
        if !tokio::time::timeout(Duration::from_secs(12), self.backend.write("catalog", &doc))
            .await
            .map_err(|_| "保存超时")??
        {
            return Err("题库已被其他设备修改，请刷新后重试。".into());
        }
        self.catalog_version += 1;
        self.catalog = catalog;
        Ok(())
    }
    pub async fn save_progress(&mut self, data: &str) -> Result<bool, String> {
        #[derive(Deserialize)]
        struct Local {
            study: Progress,
        }
        let progress = serde_json::from_str::<Local>(data)
            .map_err(|_| "学习记录无效")?
            .study;
        if self.progress == progress {
            return Ok(true);
        }
        let doc = Document {
            revision: self.progress_version,
            body: serde_json::to_string(&progress).map_err(|_| "学习记录无效")?,
        };
        if !tokio::time::timeout(
            Duration::from_secs(12),
            self.backend.write("progress", &doc),
        )
        .await
        .map_err(|_| "保存超时")??
        {
            return Ok(false);
        }
        self.progress_version += 1;
        self.progress = progress;
        Ok(true)
    }
}

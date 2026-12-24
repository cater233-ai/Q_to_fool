mod provider;

use crate::{credentials, database::Store};
pub(crate) use provider::{Profile, Reply, Turn};
use std::{collections::HashMap, sync::Mutex};
use tokio::sync::oneshot;

#[derive(Default)]
pub(crate) struct Pending(Mutex<HashMap<String, oneshot::Sender<()>>>);

impl Pending {
    pub(crate) fn cancel(&self, id: &str) {
        if let Some(tx) = self.0.lock().unwrap_or_else(|e| e.into_inner()).remove(id) {
            let _ = tx.send(());
        }
    }
}

fn load_profile(store: &Store) -> Result<Option<Profile>, String> {
    store
        .read("profile")?
        .map(|data| serde_json::from_str(&data).map_err(|_| "模型配置无法读取".into()))
        .transpose()
}

pub(crate) fn get_profile(store: &Store) -> Result<Option<(Profile, bool)>, String> {
    let Some(p) = load_profile(store)? else {
        return Ok(None);
    };
    let available = credentials::read_key(&p.base)?.is_some();
    Ok(Some((p, available)))
}

pub(crate) fn configure(
    store: &Store,
    profile: Profile,
    key: Option<String>,
    clear: bool,
) -> Result<(Profile, bool), String> {
    let p = profile.normalized()?;
    credentials::update(&p.base, key, clear)?;
    let available = credentials::read_key(&p.base)?.is_some();
    store.write(
        "profile",
        &serde_json::to_string(&p).map_err(|_| "模型配置无法序列化")?,
    )?;
    Ok((p, available))
}

pub(crate) async fn ask(
    store: &Store,
    pending: &Pending,
    id: String,
    turn: Turn,
    base: String,
) -> Result<Reply, String> {
    let p = load_profile(store)?.ok_or("请先在设置 → Agent 中保存模型配置")?;
    if base != p.base {
        return Err("服务地址已变化，请重新打开会话".into());
    }
    let key = credentials::read_key(&p.base)?;
    let (tx, rx) = oneshot::channel();
    {
        let mut map = pending.0.lock().map_err(|_| "请求管理器不可用")?;
        if map.contains_key(&id) {
            return Err("请求正在处理".into());
        }
        map.insert(id.clone(), tx);
    }
    let result = tokio::select! {
        answer = provider::request(p, key, turn) => answer,
        _ = rx => Err("已停止生成".to_string())
    };
    pending
        .0
        .lock()
        .map_err(|_| "请求管理器不可用")?
        .remove(&id);
    result
}

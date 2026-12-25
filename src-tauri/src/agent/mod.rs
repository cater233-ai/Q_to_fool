mod provider;

use crate::{credentials, database::Store};
pub(crate) use provider::{Profile, Reply, Turn};
use std::{collections::HashMap, sync::Mutex};
use tokio::sync::oneshot;

enum RequestState {
    Running(oneshot::Sender<()>),
    Cancelled(std::time::Instant),
}

#[derive(Default)]
pub(crate) struct Pending(Mutex<HashMap<String, RequestState>>);

impl Pending {
    fn register(&self, id: &str) -> Result<oneshot::Receiver<()>, String> {
        let mut map = self.0.lock().map_err(|_| "请求管理器不可用")?;
        match map.get(id) {
            Some(RequestState::Cancelled(_)) => {
                map.remove(id);
                return Err("已停止生成".into());
            }
            Some(RequestState::Running(_)) => return Err("请求正在处理".into()),
            None => {}
        }
        let (tx, rx) = oneshot::channel();
        map.insert(id.into(), RequestState::Running(tx));
        Ok(rx)
    }

    pub(crate) fn cancel(&self, id: &str) {
        let mut map = self.0.lock().unwrap_or_else(|e| e.into_inner());
        map.retain(|_, v| !matches!(v,RequestState::Cancelled(at) if at.elapsed().as_secs() > 120));
        if let Some(RequestState::Running(tx)) = map.remove(id) {
            let _ = tx.send(());
        } else if map.len() < 512 {
            // 异步 ask 可能比同步 stop 更晚开始。
            map.insert(
                id.into(),
                RequestState::Cancelled(std::time::Instant::now()),
            );
        }
    }
}

fn load_profile(store: &Store) -> Result<Option<Profile>, String> {
    store
        .read("profile")?
        .map(|data| serde_json::from_str(&data).map_err(|_| "模型配置无法读取".into()))
        .transpose()
}

pub(crate) fn get_profile(store: &Store) -> Result<Option<(Profile, Option<bool>)>, String> {
    let Some(p) = load_profile(store)? else {
        return Ok(None);
    };
    let available = credentials::read_key(&p.base)
        .ok()
        .map(|value| value.is_some());
    Ok(Some((p, available)))
}

pub(crate) fn configure(
    store: &Store,
    profile: Profile,
    key: Option<String>,
    clear: bool,
) -> Result<(Profile, bool), String> {
    let p = profile.normalized()?;
    let json = serde_json::to_string(&p).map_err(|_| "模型配置无法序列化")?;
    let previous = credentials::read_key(&p.base)?;
    let available = persist_profile(
        previous,
        key,
        clear,
        |value, remove| credentials::update(&p.base, value, remove),
        || store.write_profile(&json),
    )?;
    Ok((p, available))
}

// 凭据管理器和 SQLite 不能共享事务，第二步失败时恢复此前的凭据。
fn persist_profile(
    previous: Option<String>,
    key: Option<String>,
    clear: bool,
    mut write_key: impl FnMut(Option<String>, bool) -> Result<(), String>,
    write_profile: impl FnOnce() -> Result<(), String>,
) -> Result<bool, String> {
    let change = clear || key.as_deref().is_some_and(|s| !s.trim().is_empty());
    if change {
        write_key(key, clear)?;
    }
    let had_key = previous.is_some();
    if let Err(error) = write_profile() {
        if change && write_key(previous, !had_key).is_err() {
            return Err("配置未保存，恢复旧密钥失败。请在凭据管理器中核对。".into());
        }
        return Err(error);
    }
    Ok(if change { !clear } else { had_key })
}

pub(crate) async fn ask(
    store: &Store,
    pending: &Pending,
    id: String,
    turn: Turn,
    base: String,
) -> Result<Reply, String> {
    let mut rx = pending.register(&id)?;
    let result = async {
        let p = load_profile(store)?.ok_or("请先在设置 → Agent 中保存模型配置")?;
        if base != p.base {
            return Err("服务地址已变化，请重新打开会话".into());
        }
        let key = credentials::read_key(&p.base)?;
        tokio::select! {
            biased;
            _ = &mut rx => Err("已停止生成".to_string()),
            answer = provider::request(p, key, turn) => answer,
        }
    }
    .await;
    pending
        .0
        .lock()
        .map_err(|_| "请求管理器不可用")?
        .remove(&id);
    result
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn failed_profile_write_restores_credentials() {
        for old in [None, Some("previous".to_string())] {
            for clear in [false, true] {
                let mut stored = old.clone();
                let result = persist_profile(
                    old.clone(),
                    Some("replacement".into()),
                    clear,
                    |key, remove| {
                        stored = if remove { None } else { key };
                        Ok(())
                    },
                    || Err("database locked".into()),
                );
                assert!(result.is_err());
                assert_eq!(stored, old);
            }
        }
    }

    #[test]
    fn cancellation_before_and_after_registration() {
        let pending = Pending::default();
        pending.cancel("early");
        assert!(pending.register("early").is_err());
        let mut receiver = pending.register("started").unwrap();
        assert!(pending.register("started").is_err());
        pending.cancel("started");
        assert!(receiver.try_recv().is_ok());
    }
}

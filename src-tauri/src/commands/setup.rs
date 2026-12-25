use crate::{
    database::Store,
    remote::{Connection, Direct, Remote, Runtime},
};
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::State;
use uuid::Uuid;

#[derive(Serialize, Deserialize)]
pub(crate) struct Identity {
    name: String,
    avatar: Option<String>,
    #[serde(rename = "avatarSeed")]
    avatar_seed: Option<u32>,
}
#[derive(Serialize, Deserialize)]
pub(crate) struct Setup {
    person: Identity,
    connection: Connection,
    remember: bool,
}
#[derive(Serialize, Deserialize)]
struct Saved {
    setup: Setup,
    credential: Option<String>,
}

fn validate(person: &Identity) -> Result<(), String> {
    if person.name.trim().is_empty() || person.name.chars().count() > 40 {
        return Err("请输入 1 至 40 个字符的名字。".into());
    }
    if let Some(data) = &person.avatar {
        if data.len() > 300000 || !data.starts_with("data:image/webp;base64,") {
            return Err("头像格式无效。".into());
        }
    }
    Ok(())
}
fn entry(id: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new("com.uuuu1415.qtofool.database", id).map_err(|_| "无法访问系统凭据".into())
}
fn read(store: &Store) -> Result<Option<Saved>, String> {
    store
        .read("setup")?
        .map(|s| serde_json::from_str(&s).map_err(|_| "无法读取初始化配置".into()))
        .transpose()
}
fn write(store: &Store, saved: &Saved) -> Result<(), String> {
    store.write_setting(
        "setup",
        &serde_json::to_string(saved).map_err(|_| "无法保存初始化配置")?,
    )
}
#[tauri::command]
pub(crate) fn get_setup(store: State<Store>) -> Result<Option<Setup>, String> {
    Ok(read(&store)?.map(|s| s.setup))
}
#[tauri::command]
pub(crate) fn save_identity(store: State<Store>, person: Identity) -> Result<(), String> {
    validate(&person)?;
    let mut saved = read(&store)?.ok_or("尚未初始化")?;
    saved.setup.person = person;
    write(&store, &saved)
}
#[tauri::command]
pub(crate) async fn test_connection(
    connection: Connection,
    password: String,
) -> Result<(), String> {
    Direct::open(&connection, &password).await?;
    Ok(())
}

#[tauri::command]
pub(crate) async fn restore_connection(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
) -> Result<bool, String> {
    let Some(saved) = read(&store)? else {
        return Ok(false);
    };
    let cfg = saved.setup.connection;
    if cfg.kind == "sqlite" {
        return Ok(true);
    }
    let mut active = runtime.0.lock().await;
    if let Some(current) = active.as_mut().filter(|a| a.config == cfg) {
        tokio::time::timeout(Duration::from_secs(15), current.refresh())
            .await
            .map_err(|_| "刷新超时")??;
        return Ok(true);
    }
    let Some(id) = saved.credential else {
        return Ok(false);
    };
    let password = entry(&id)?
        .get_password()
        .map_err(|_| "无法读取已保存的数据库密码，请重新输入。")?;
    *active = Some(connect(cfg, &password).await?);
    Ok(true)
}
async fn connect(cfg: Connection, password: &str) -> Result<Remote, String> {
    tokio::time::timeout(Duration::from_secs(20), Remote::load(cfg, password))
        .await
        .map_err(|_| "连接超时，请重试。")?
}
#[tauri::command]
pub(crate) async fn activate_setup(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
    mut setup: Setup,
    password: String,
) -> Result<(), String> {
    validate(&setup.person)?;
    let mut active = runtime.0.lock().await;
    let previous = read(&store)?;
    let cfg = &setup.connection;
    setup.remember &= matches!(cfg.kind.as_str(), "mysql" | "postgres");
    let next = if cfg.kind == "sqlite" {
        None
    } else {
        Some(connect(cfg.clone(), &password).await?)
    };
    let credential = if setup.remember {
        let id = Uuid::new_v4().to_string();
        entry(&id)?
            .set_password(&password)
            .map_err(|_| "无法保存数据库密码，请取消记住密码后重试。")?;
        Some(id)
    } else {
        None
    };
    let saved = Saved { setup, credential };
    if let Err(e) = write(&store, &saved) {
        if let Some(id) = saved.credential {
            let _ = entry(&id)?.delete_credential();
        }
        return Err(e);
    }
    *active = next;
    if let Some(id) = previous.and_then(|s| s.credential) {
        if let Ok(secret) = entry(&id) {
            let _ = secret.delete_credential();
        }
    }
    Ok(())
}
#[tauri::command]
pub(crate) async fn sign_out(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
) -> Result<(), String> {
    let mut active = runtime.0.lock().await;
    if let Some(mut saved) = read(&store)? {
        if let Some(id) = saved.credential.take() {
            match entry(&id)?.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => {}
                _ => return Err("无法清除已保存的数据库密码".into()),
            }
        }
        saved.setup.remember = false;
        write(&store, &saved)?;
    }
    *active = None;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn legacy_avatar_survives_seed_upgrade() {
        let mut person: Identity =
            serde_json::from_str(r#"{"name":"Lin","avatar":"data:image/webp;base64,AA=="}"#)
                .unwrap();
        assert_eq!(person.avatar_seed, None);
        person.avatar_seed = Some(u32::MAX);
        let saved = serde_json::to_value(&person).unwrap();
        assert_eq!(saved["avatarSeed"], u32::MAX);
        let restored: Identity = serde_json::from_value(saved).unwrap();
        assert_eq!(restored.avatar_seed, person.avatar_seed);
        assert_eq!(restored.avatar, person.avatar);
    }
}

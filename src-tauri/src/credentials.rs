fn credential(base: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new("com.uuuu1415.qtofool.agent", base)
        .map_err(|_| "无法访问 Windows 凭据管理器".into())
}
pub(crate) fn read_key(base: &str) -> Result<Option<String>, String> {
    match credential(base)?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("读取凭据失败，请检查 Windows 凭据管理器".into()),
    }
}

pub(crate) fn update(base: &str, key: Option<String>, clear: bool) -> Result<(), String> {
    let entry = credential(base)?;
    if clear {
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => {}
            _ => return Err("无法移除密钥".into()),
        }
    } else if let Some(token) = key.filter(|s| !s.trim().is_empty()) {
        if token.chars().any(char::is_control) {
            return Err("密钥格式不正确".into());
        }
        #[cfg(windows)]
        if token.trim().encode_utf16().count() > 1280 {
            return Err(
                "API Key 超出 Windows 凭据管理器的上限（1280 个 UTF-16 代码单元）。".into(),
            );
        }
        entry
            .set_password(token.trim())
            .map_err(|_| "无法写入 Windows 凭据管理器")?;
    }
    Ok(())
}

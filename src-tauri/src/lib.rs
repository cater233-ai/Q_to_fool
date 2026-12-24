mod agent;
mod commands;
mod credentials;
mod database;

use agent::Pending;
use database::Store;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            app.manage(Store::open(&dir.join("study.sqlite3"))?);
            Ok(())
        })
        .manage(Pending::default())
        .invoke_handler(tauri::generate_handler![
            commands::workspace::load_workspace,
            commands::workspace::save_workspace,
            commands::agent::get_profile,
            commands::agent::configure,
            commands::agent::ask,
            commands::agent::stop,
        ])
        .run(tauri::generate_context!())
        .expect("无法启动 Q_to_fool");
}

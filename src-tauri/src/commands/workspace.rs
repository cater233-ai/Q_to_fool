use crate::database::Store;
use tauri::State;

#[tauri::command]
pub(crate) fn load_workspace(store: State<Store>) -> Result<Option<String>, String> {
    store.read("workspace")
}
#[tauri::command]
pub(crate) fn save_workspace(store: State<Store>, data: String) -> Result<(), String> {
    store.write("workspace", &data)
}

use crate::agent::{self, Pending, Profile, Reply, Turn};
use crate::database::Store;
use tauri::State;

#[tauri::command]
pub(crate) fn get_profile(store: State<Store>) -> Result<Option<(Profile, Option<bool>)>, String> {
    agent::get_profile(&store)
}

#[tauri::command]
pub(crate) fn configure(
    store: State<Store>,
    profile: Profile,
    key: Option<String>,
    clear: bool,
) -> Result<(Profile, bool), String> {
    agent::configure(&store, profile, key, clear)
}

#[tauri::command]
pub(crate) fn stop(pending: State<Pending>, id: String) {
    pending.cancel(&id);
}

#[tauri::command]
pub(crate) async fn ask(
    store: State<'_, Store>,
    pending: State<'_, Pending>,
    id: String,
    turn: Turn,
    base: String,
) -> Result<Reply, String> {
    agent::ask(&store, &pending, id, turn, base).await
}

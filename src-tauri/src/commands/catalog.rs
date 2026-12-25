use crate::{
    database::{
        catalog::{Bank, Catalog},
        Store,
    },
    remote::Runtime,
};
use tauri::State;

#[tauri::command]
pub(crate) async fn load_catalog(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
) -> Result<Catalog, String> {
    match runtime.0.lock().await.as_ref() {
        Some(remote) => Ok(remote.catalog.clone()),
        None => store.catalog(),
    }
}

#[tauri::command]
pub(crate) async fn save_bank(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
    mut bank: Bank,
) -> Result<Bank, String> {
    let mut active = runtime.0.lock().await;
    let Some(remote) = active.as_mut() else {
        return store.save_bank(bank);
    };
    let mut catalog = remote.catalog.clone();
    if let Some(id) = bank.id {
        let current = catalog
            .banks
            .iter_mut()
            .find(|b| b.id == Some(id))
            .ok_or("题库不存在")?;
        *current = bank.clone();
    } else {
        bank.id = Some(catalog.banks.iter().filter_map(|b| b.id).max().unwrap_or(0) + 1);
        catalog.banks.push(bank.clone());
    }
    remote.save_catalog(catalog).await?;
    Ok(bank)
}

#[tauri::command]
pub(crate) async fn save_question_tags(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
    id: i64,
    tags: Vec<String>,
) -> Result<(), String> {
    let mut active = runtime.0.lock().await;
    let Some(remote) = active.as_mut() else {
        return store.save_question_tags(id, tags);
    };
    let mut catalog = remote.catalog.clone();
    catalog
        .questions
        .iter_mut()
        .find(|q| q.id == id)
        .ok_or("题目不存在")?
        .tags = tags;
    remote.save_catalog(catalog).await
}

#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

use reqwest::{redirect::Policy, Client};
use serde_json::Value;
use std::{collections::HashMap, path::PathBuf, sync::Mutex, time::Duration};
use tauri::{AppHandle, Manager, State};
use tokio::sync::watch;

#[path = "commands/investigation.rs"]
mod investigation;
use rscope_domain as sources;
use rscope_storage as storage;
type Result<T> = std::result::Result<T, String>;
type Jobs = Mutex<HashMap<String, (String, watch::Sender<bool>)>>;
struct Local {
    path: PathBuf,
    jobs: Jobs,
    client: Client,
}

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
#[tauri::command]
fn history(local: State<Local>) -> Result<Vec<Value>> {
    storage::history(&local.path)
}

#[tauri::command]
fn events(id: String, local: State<Local>) -> Result<Vec<Value>> {
    storage::events(&local.path, &id)
}

#[tauri::command]
async fn investigation_snapshot(id: String, local: State<'_, Local>) -> Result<Option<Value>> {
    let path = local.path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        storage::snapshot_rows(&path, &id)
            .map(|saved| saved.map(|(run, rows)| sources::unified::snapshot(&run, rows)))
    })
    .await
    .map_err(err)?
}

#[tauri::command]
fn preferences(value: Option<Value>, local: State<Local>) -> Result<Value> {
    storage::preferences(&local.path, value)
}

#[tauri::command]
async fn location(local: State<'_, Local>) -> Result<Value> {
    sources::geo(&local.client, "").await
}

#[tauri::command]
async fn geo_dataset_status(local: State<'_, Local>) -> Result<Value> {
    let path = local.path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        use serde_json::json;
        match storage::geo_dataset(&path) {
            Ok(None) => json!({"state":"unavailable"}),
            Ok(Some((document, sha256))) => sources::geo_dataset::Dataset::load(&document, &sha256)
                .map(|dataset| dataset.status())
                .unwrap_or_else(|_| json!({"state":"corrupt"})),
            Err(_) => json!({"state":"corrupt"}),
        }
    })
    .await
    .map_err(err)
}

#[tauri::command]
async fn install_geo_dataset(
    document: String,
    sha256: String,
    local: State<'_, Local>,
) -> Result<Value> {
    let path = local.path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let dataset = sources::geo_dataset::Dataset::load(&document, &sha256)?;
        let status = dataset.status();
        if status["state"] == "expired" {
            return Err("The replacement dataset has expired.".into());
        }
        storage::replace_geo_dataset(&path, &document, &sha256)?;
        Ok(status)
    })
    .await
    .map_err(err)?
}

#[tauri::command]
fn cancel(id: String, local: State<Local>) -> Result<()> {
    if let Some((_, signal)) = local.jobs.lock().map_err(err)?.get(&id) {
        let _ = signal.send(true);
    }
    Ok(())
}

#[tauri::command]
fn investigate(input: String, id: String, app: AppHandle, local: State<Local>) -> Result<()> {
    investigation::start(&input, &id, app, &local)
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_local_data_dir()?;
            let dir = std::env::var_os("RSCOPE_DATA_DIR")
                .map(PathBuf::from)
                .filter(|path| path.is_absolute())
                .unwrap_or(dir);
            std::fs::create_dir_all(&dir)?;
            let path = dir.join("rscope.sqlite");
            storage::initialize(&path)?;
            app.manage(Local {
                path,
                jobs: Mutex::default(),
                client: Client::builder()
                    .timeout(Duration::from_secs(9))
                    .redirect(Policy::none())
                    .user_agent("RSCOPE/0.1")
                    .build()?,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            investigate,
            cancel,
            events,
            investigation_snapshot,
            geo_dataset_status,
            install_geo_dataset,
            history,
            preferences,
            location
        ])
        .run(tauri::generate_context!())
        .expect("RSCOPE failed to start");
}

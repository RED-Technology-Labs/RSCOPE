#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use reqwest::{redirect::Policy, Client};
use serde_json::Value;
use std::{collections::HashMap, path::PathBuf, sync::Mutex, time::Duration};
use tauri::{AppHandle, Manager, State};
use tokio::sync::watch;

mod investigation;
mod sources;
mod storage;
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
fn domain(input: &str) -> Result<String> {
    let input = input.trim();
    let name = input.strip_suffix('.').unwrap_or(input);
    if name.contains(['/', ':', '@', '#', '?', '\\', '%']) {
        return Err("Enter a domain name without a URL or port.".into());
    }
    let host = match url::Host::parse(name) {
        Ok(url::Host::Domain(d)) => d.to_ascii_lowercase(),
        _ => return Err("Enter a public domain name.".into()),
    };
    if host.len() > 253
        || !host.contains('.')
        || host.split('.').any(|l| {
            l.is_empty()
                || l.len() > 63
                || l.starts_with('-')
                || l.ends_with('-')
                || !l.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        })
        || [
            "local",
            "localhost",
            "internal",
            "test",
            "invalid",
            "example",
            "onion",
            "home",
            "lan",
        ]
        .contains(&host.rsplit('.').next().unwrap_or(""))
    {
        return Err("Enter a valid public domain name.".into());
    }
    Ok(host)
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
fn preferences(value: Option<Value>, local: State<Local>) -> Result<Value> {
    storage::preferences(&local.path, value)
}

#[tauri::command]
async fn location(local: State<'_, Local>) -> Result<Value> {
    sources::geo(&local.client, "").await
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
            #[cfg(debug_assertions)]
            let dir = std::env::var_os("RSCOPE_TEST_DATA_DIR")
                .map(PathBuf::from)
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
            history,
            preferences,
            location
        ])
        .run(tauri::generate_context!())
        .expect("RSCOPE failed to start");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn domain_validation() {
        assert_eq!(domain(" EXAMPLE.COM. ").unwrap(), "example.com");
        assert_eq!(domain("b\u{00fc}cher.de").unwrap(), "xn--bcher-kva.de");
        for input in [
            "https://example.com",
            "127.0.0.1",
            "a.local",
            "a..com",
            "a.com:443",
            "a.com%2f",
            "a-.com",
        ] {
            assert!(domain(input).is_err(), "{input}");
        }
    }
}

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use chrono::Utc;
use reqwest::{redirect::Policy, Client};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::{sync::watch, task::JoinSet};

mod sources;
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
fn database(path: &PathBuf) -> Result<Connection> {
    let db = Connection::open(path).map_err(err)?;
    db.busy_timeout(Duration::from_secs(5)).map_err(err)?;
    Ok(db)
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
    let db = database(&local.path)?;
    let mut statement = db
        .prepare("SELECT id, domain, started, status FROM runs ORDER BY started DESC")
        .map_err(err)?;
    let rows = statement.query_map([], |r| Ok(json!({"id":r.get::<_,String>(0)?,"domain":r.get::<_,String>(1)?,"started":r.get::<_,String>(2)?,"status":r.get::<_,String>(3)?}))).map_err(err)?;
    rows.collect::<std::result::Result<Vec<_>, _>>()
        .map_err(err)
}

#[tauri::command]
fn events(id: String, local: State<Local>) -> Result<Vec<Value>> {
    let db = database(&local.path)?;
    let mut statement = db
        .prepare("SELECT payload FROM events WHERE run_id=? ORDER BY sequence")
        .map_err(err)?;
    let rows = statement
        .query_map([id], |r| r.get::<_, String>(0))
        .map_err(err)?;
    rows.map(|r| serde_json::from_str(&r.map_err(err)?).map_err(err))
        .collect()
}

#[tauri::command]
fn preferences(value: Option<Value>, local: State<Local>) -> Result<Value> {
    let db = database(&local.path)?;
    if let Some(value) = value {
        db.execute(
            "INSERT OR REPLACE INTO settings VALUES ('workspace',?)",
            [value.to_string()],
        )
        .map_err(err)?;
        return Ok(value);
    }
    use rusqlite::OptionalExtension;
    let saved = db
        .query_row(
            "SELECT value FROM settings WHERE key='workspace'",
            [],
            |r| r.get::<_, String>(0),
        )
        .optional()
        .map_err(err)?;
    saved
        .map(|s| serde_json::from_str(&s).map_err(err))
        .unwrap_or_else(|| Ok(json!({})))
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

struct Run {
    app: AppHandle,
    id: String,
    db: PathBuf,
    sequence: u64,
}
impl Run {
    fn emit(&mut self, stage: &str, status: &str, data: Value) -> Result<()> {
        self.sequence += 1;
        let event = json!({"id":self.id,"sequence":self.sequence,"stage":stage,"status":status,"at":Utc::now().to_rfc3339(),"data":data});
        let mut db = database(&self.db)?;
        let transaction = db.transaction().map_err(err)?;
        transaction
            .execute(
                "INSERT INTO events VALUES (?,?,?)",
                params![self.id, self.sequence, event.to_string()],
            )
            .map_err(err)?;
        if stage == "Investigation" && status != "started" {
            transaction
                .execute(
                    "UPDATE runs SET status=? WHERE id=?",
                    params![status, self.id],
                )
                .map_err(err)?;
        }
        transaction.commit().map_err(err)?;
        let _ = self.app.emit("investigation", event);
        Ok(())
    }
}

#[tauri::command]
fn investigate(input: String, id: String, app: AppHandle, local: State<Local>) -> Result<()> {
    let name = domain(&input)?;
    let id = uuid::Uuid::parse_str(&id).map_err(err)?.to_string();
    let mut jobs = local.jobs.lock().map_err(err)?;
    if !jobs.is_empty() {
        return Err("Finish or cancel the current investigation first.".into());
    }
    database(&local.path)?
        .execute(
            "INSERT INTO runs VALUES (?,?,?,'running')",
            params![id, name, Utc::now().to_rfc3339()],
        )
        .map_err(err)?;
    let (sender, mut cancel) = watch::channel(false);
    jobs.insert(id.clone(), (name.clone(), sender));
    let client = local.client.clone();
    let mut run = Run {
        app: app.clone(),
        id: id.clone(),
        db: local.path.clone(),
        sequence: 0,
    };
    tauri::async_runtime::spawn(async move {
        let result = async {
            run.emit("Investigation","started",json!({"domain":name}))?;
            let mut tasks = JoinSet::new();
            for stage in sources::STAGES {
                run.emit(stage,"started",Value::Null)?;
                let (client, name) = (client.clone(), name.clone());
                tasks.spawn(async move { (*stage, sources::collect(stage, &client, &name).await) });
            }
            let mut summary = Vec::new();
            loop {
                tokio::select! {
                    biased;
                    _ = cancel.changed() => {
                        tasks.abort_all();
                        return run.emit("Investigation","cancelled",Value::Null);
                    }
                    result = tasks.join_next() => match result {
                        Some(Ok((stage, Ok(value)))) => {
                            let unavailable = match stage {
                                "DNS" | "Mail" => value["observations"].as_array().is_some_and(|rows| rows.iter().all(|row| row.get("message").is_some())),
                                "Web" => value["http"].get("message").is_some() && value["https"].get("message").is_some(),
                                _ => false,
                            };
                            let status = if unavailable { "unavailable" } else { "completed" };
                            run.emit(stage, status, value)?;
                            summary.push(json!({"stage":stage,"status":status,"evidence_sequence":run.sequence}));
                        },
                        Some(Ok((stage, Err(message)))) => {
                            run.emit(stage,"unavailable",json!({"message":message}))?;
                            summary.push(json!({"stage":stage,"status":"unavailable","evidence_sequence":run.sequence}));
                        },
                        Some(Err(error)) => run.emit("Collector","unavailable",json!({"message":error.to_string()}))?,
                        None => break,
                    }
                }
            }
            run.emit("Investigation","completed",json!({"domain":name,"stages":summary}))
        }.await;
        if let Err(message) = result {
            let _ = run.emit("Investigation", "unavailable", json!({"message":message}));
        }
        if let Ok(mut jobs) = app.state::<Local>().jobs.lock() {
            jobs.remove(&id);
        }
    });
    Ok(())
}

fn main() {
    tauri::Builder::default().setup(|app| {
        let dir = app.path().app_local_data_dir()?;
        std::fs::create_dir_all(&dir)?;
        let path = dir.join("rscope.sqlite");
        let db = Connection::open(&path)?;
        db.execute_batch("PRAGMA journal_mode=WAL;")?;
        if db.pragma_query_value(None, "user_version", |r| r.get::<_,i64>(0))? == 0 {
            db.execute_batch("BEGIN; CREATE TABLE runs(id TEXT PRIMARY KEY,domain TEXT,started TEXT,status TEXT);
                CREATE TABLE events(run_id TEXT,sequence INTEGER,payload TEXT,PRIMARY KEY(run_id,sequence));
                CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT); PRAGMA user_version=1; COMMIT;")?;
        }
        db.execute("UPDATE runs SET status='interrupted' WHERE status='running'", [])?;
        app.manage(Local {path,jobs:Mutex::default(),client:Client::builder().timeout(Duration::from_secs(9)).redirect(Policy::none()).user_agent("RSCOPE/0.1").build()?});
        Ok(())
    }).invoke_handler(tauri::generate_handler![investigate, cancel, events, history, preferences, location])
        .run(tauri::generate_context!()).expect("RSCOPE failed to start");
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

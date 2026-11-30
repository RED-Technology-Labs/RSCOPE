use super::{err, sources, storage, Local, Result};
use chrono::Utc;
use rscope_domain::domain;
use rusqlite::params;
use serde_json::{json, Value};
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, Manager};
use tokio::{sync::watch, task::JoinSet};

struct Run {
    app: AppHandle,
    id: String,
    db: PathBuf,
    sequence: u64,
}
impl Run {
    fn emit(&mut self, stage: &str, status: &str, data: Value) -> Result<()> {
        self.sequence += 1;
        let event = storage::InvestigationEvent {
            version: 1,
            id: &self.id,
            sequence: self.sequence,
            stage,
            status,
            at: Utc::now().to_rfc3339(),
            data,
        };
        storage::persist_event(&self.db, &event)?;
        let _ = self.app.emit("investigation", event);
        Ok(())
    }
}

pub fn start(input: &str, id: &str, app: AppHandle, local: &Local) -> Result<()> {
    let name = domain(input)?;
    let id = uuid::Uuid::parse_str(id).map_err(err)?.to_string();
    let mut jobs = local.jobs.lock().map_err(err)?;
    if !jobs.is_empty() {
        return Err("Finish or cancel the current investigation first.".into());
    }
    storage::database(&local.path)?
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

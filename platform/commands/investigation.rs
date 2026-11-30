use super::{err, sources, storage, Local, Result};
use chrono::Utc;
use rscope_domain::domain;
use serde_json::{json, Value};
use std::{collections::HashMap, path::PathBuf, sync::Arc, time::Duration};
use tauri::{AppHandle, Emitter, Manager};
use tokio::{sync::watch, task::JoinSet};

struct Run {
    app: AppHandle,
    id: String,
    db: PathBuf,
    sequence: u64,
    domain: String,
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
        let fragment = sources::unified::project(
            &self.domain,
            event.sequence,
            stage,
            status,
            &event.at,
            &event.data,
        );
        storage::persist_event(&self.db, &event, fragment.as_ref())?;
        if stage == "Investigation" && status != "started" {
            if let Ok(mut jobs) = self.app.state::<Local>().jobs.lock() {
                jobs.remove(&self.id);
            }
        }
        let _ = self.app.emit("investigation", event);
        Ok(())
    }
}

fn collector_status(stage: &str, data: &Value) -> &'static str {
    let unavailable = match stage {
        "DNS" | "Mail" => data["observations"].as_array().is_none_or(|rows| {
            rows.iter().all(|row| {
                matches!(
                    row["outcome"].as_str(),
                    Some("query_failed" | "resolver_error")
                )
            })
        }),
        "Web" => data["http"].get("message").is_some() && data["https"].get("message").is_some(),
        _ => false,
    };
    if unavailable {
        "unavailable"
    } else {
        "completed"
    }
}

pub fn start(input: &str, id: &str, app: AppHandle, local: &Local) -> Result<()> {
    let name = domain(input)?;
    let id = uuid::Uuid::parse_str(id).map_err(err)?.to_string();
    let mut jobs = local.jobs.lock().map_err(err)?;
    if !jobs.is_empty() {
        return Err("Finish or cancel the current investigation first.".into());
    }
    storage::create_run(&local.path, &id, &name, &Utc::now().to_rfc3339())?;
    let (sender, mut cancel) = watch::channel(false);
    jobs.insert(id.clone(), (name.clone(), sender));
    let client = local.client.clone();
    let mut run = Run {
        app: app.clone(),
        id: id.clone(),
        db: local.path.clone(),
        sequence: 0,
        domain: name.clone(),
    };
    let input = input.trim().to_owned();
    let path = local.path.clone();
    tauri::async_runtime::spawn(async move {
        let result = async {
            run.emit("Investigation","started",json!({"domain":name,"input":input}))?;
            let mut tasks = JoinSet::new();
            let mut pending = HashMap::new();
            let dataset = tauri::async_runtime::spawn_blocking(move || storage::geo_dataset(&path).ok().flatten()
                .and_then(|(document, sha256)| sources::geo_dataset::Dataset::load(&document, &sha256).ok()))
                .await.ok().flatten();
            let run_sources = Arc::new(sources::RunSources::with_geo_dataset(dataset));
            for &stage in sources::STAGES {
                run.emit(stage,"started",Value::Null)?;
                let (client, name, run_sources) = (client.clone(), name.clone(), run_sources.clone());
                let task = tasks.spawn(async move {
                    tokio::time::timeout(Duration::from_secs(45), run_sources.collect(stage, &client, &name))
                        .await.unwrap_or_else(|_| Err("Collector deadline exceeded (45 seconds).".into()))
                });
                pending.insert(task.id(), stage);
            }
            let mut summary = Vec::new();
            loop {
                let completed = tokio::select! {
                    biased;
                    _ = cancel.changed() => {
                        tasks.shutdown().await;
                        for stage in sources::STAGES.iter().filter(|stage| pending.values().any(|value| value == *stage)) {
                            run.emit(stage, "cancelled", json!({"message":"Collection cancelled before evidence was recorded."}))?;
                        }
                        return run.emit("Investigation","cancelled",json!({"domain":name}));
                    }
                    result = tasks.join_next_with_id() => result
                };
                let (id, result, task_failed) = match completed {
                    Some(Ok((id, result))) => (id, result, false),
                    Some(Err(error)) => (error.id(), Err(format!("Collector task failed: {error}")), true),
                    None => break,
                };
                let Some(stage) = pending.remove(&id) else { continue };
                let (status, data) = match result {
                    Ok(data) => (collector_status(stage, &data), data),
                    Err(message) => (if task_failed { "failed" } else { "unavailable" }, json!({"message":message})),
                };
                run.emit(stage, status, data)?;
                summary.push(json!({"stage":stage,"status":status,"evidence_sequence":run.sequence}));
            }
            let status = if summary.iter().any(|stage| stage["status"] == "completed") { "completed" }
                else if summary.iter().any(|stage| stage["status"] == "failed") { "failed" }
                else { "unavailable" };
            run.emit("Investigation",status,json!({"domain":name,"stages":summary}))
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

type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::{path::Path, time::Duration};

#[derive(Clone, serde::Serialize)]
pub struct InvestigationEvent<'a> {
    pub version: u8,
    pub id: &'a str,
    pub sequence: u64,
    pub stage: &'a str,
    pub status: &'a str,
    pub at: String,
    pub data: Value,
}

fn database(path: &Path) -> Result<Connection> {
    let db = Connection::open(path).map_err(err)?;
    db.busy_timeout(Duration::from_secs(5)).map_err(err)?;
    Ok(db)
}
pub fn create_run(path: &Path, id: &str, domain: &str, started: &str) -> Result<()> {
    database(path)?
        .execute(
            "INSERT INTO runs VALUES (?,?,?,'running')",
            params![id, domain, started],
        )
        .map_err(err)?;
    Ok(())
}
pub fn history(path: &Path) -> Result<Vec<Value>> {
    let db = database(path)?;
    let mut statement = db
        .prepare("SELECT id, domain, started, status FROM runs ORDER BY started DESC")
        .map_err(err)?;
    let rows = statement.query_map([], |r| Ok(json!({"id":r.get::<_,String>(0)?,"domain":r.get::<_,String>(1)?,"started":r.get::<_,String>(2)?,"status":r.get::<_,String>(3)?}))).map_err(err)?;
    rows.collect::<std::result::Result<Vec<_>, _>>()
        .map_err(err)
}

pub fn events(path: &Path, id: &str) -> Result<Vec<Value>> {
    let db = database(path)?;
    let mut statement = db
        .prepare("SELECT payload FROM events WHERE run_id=? ORDER BY sequence")
        .map_err(err)?;
    let rows = statement
        .query_map([id], |r| r.get::<_, String>(0))
        .map_err(err)?;
    rows.map(|r| serde_json::from_str(&r.map_err(err)?).map_err(err))
        .collect()
}

pub fn preferences(path: &Path, value: Option<Value>) -> Result<Value> {
    let db = database(path)?;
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

pub fn initialize(path: &Path) -> rusqlite::Result<()> {
    let db = Connection::open(path)?;
    db.execute_batch("PRAGMA journal_mode=WAL;")?;
    if db.pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))? == 0 {
        db.execute_batch(include_str!("../../storage/migrations/0001_initial.sql"))?;
    }
    db.execute(
        "UPDATE runs SET status='interrupted' WHERE status='running'",
        [],
    )?;
    Ok(())
}

pub fn persist_event(path: &Path, event: &InvestigationEvent) -> Result<()> {
    let mut db = database(path)?;
    let transaction = db.transaction().map_err(err)?;
    let inserted = transaction
        .execute(
            "INSERT INTO events SELECT ?1, ?2, ?3 WHERE EXISTS
             (SELECT 1 FROM runs WHERE id=?1 AND status='running')",
            params![
                event.id,
                event.sequence,
                serde_json::to_string(event).map_err(err)?
            ],
        )
        .map_err(err)?;
    if inserted != 1 {
        return Err("Evidence requires an existing running investigation.".into());
    }
    if event.stage == "Investigation" && event.status != "started" {
        transaction
            .execute(
                "UPDATE runs SET status=? WHERE id=?",
                params![event.status, event.id],
            )
            .map_err(err)?;
    }
    transaction.commit().map_err(err)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn snapshot_is_ordered_and_restart_preserves_terminal_evidence() {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "rscope-storage-{}-{stamp}.sqlite",
            std::process::id()
        ));
        initialize(&path).unwrap();
        let at = "2026-11-30T12:00:00Z";
        create_run(&path, "finished", "example.com", at).unwrap();
        assert!(create_run(&path, "finished", "other.example.com", at).is_err());
        create_run(&path, "abandoned", "iana.org", at).unwrap();
        for (sequence, stage, status) in [
            (1, "Investigation", "started"),
            (2, "DNS", "completed"),
            (3, "Investigation", "completed"),
        ] {
            persist_event(
                &path,
                &InvestigationEvent {
                    version: 1,
                    id: "finished",
                    sequence,
                    stage,
                    status,
                    at: at.into(),
                    data: json!({"source":"test fixture"}),
                },
            )
            .unwrap();
        }
        initialize(&path).unwrap();
        let rows = history(&path).unwrap();
        assert!(rows
            .iter()
            .any(|row| row["id"] == "finished" && row["status"] == "completed"));
        assert!(rows
            .iter()
            .any(|row| row["id"] == "abandoned" && row["status"] == "interrupted"));
        let snapshot = events(&path, "finished").unwrap();
        assert_eq!(
            snapshot
                .iter()
                .map(|row| row["sequence"].as_u64().unwrap())
                .collect::<Vec<_>>(),
            [1, 2, 3]
        );
        assert_eq!(snapshot[1]["data"]["source"], "test fixture");
        std::fs::remove_file(path).unwrap();
    }
}

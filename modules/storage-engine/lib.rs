type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
use rusqlite::{params, Connection, OptionalExtension};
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

pub fn geo_dataset(path: &Path) -> Result<Option<(String, String)>> {
    database(path)?
        .query_row(
            "SELECT value FROM settings WHERE key='geoip.dataset'",
            [],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(err)?
        .map(|value| serde_json::from_str(&value).map_err(err))
        .transpose()
}

pub fn replace_geo_dataset(path: &Path, document: &str, sha256: &str) -> Result<()> {
    let value = serde_json::to_string(&(document, sha256)).map_err(err)?;
    database(path)?
        .execute(
            "INSERT OR REPLACE INTO settings(key,value) VALUES ('geoip.dataset',?1)",
            [value],
        )
        .map_err(err)?;
    Ok(())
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
    db.busy_timeout(Duration::from_secs(5))?;
    db.execute_batch("PRAGMA journal_mode=WAL;")?;
    if db.pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))? == 0 {
        db.execute_batch(include_str!("../../storage/migrations/0001_initial.sql"))?;
    }
    if db.pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))? == 1 {
        db.execute_batch(include_str!("../../storage/migrations/0002_unified.sql"))?;
    }
    db.execute(
        "UPDATE runs SET status='interrupted' WHERE status='running'",
        [],
    )?;
    Ok(())
}

pub fn persist_event(
    path: &Path,
    event: &InvestigationEvent,
    fragment: Option<&impl serde::Serialize>,
) -> Result<()> {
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
    if let Some(fragment) = fragment {
        transaction
            .execute(
                "INSERT INTO unified_fragments VALUES (?1, ?2, ?3)",
                params![
                    event.id,
                    event.sequence,
                    serde_json::to_string(fragment).map_err(err)?
                ],
            )
            .map_err(err)?;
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

type SnapshotRows<T> = (Value, Vec<(Value, Option<T>)>);

pub fn snapshot_rows<T: serde::de::DeserializeOwned>(
    path: &Path,
    id: &str,
) -> Result<Option<SnapshotRows<T>>> {
    let mut db = database(path)?;
    let transaction = db.transaction().map_err(err)?;
    let Some(run) = transaction
        .query_row(
            "SELECT domain, started, status FROM runs WHERE id=?",
            [id],
            |row| {
                Ok(json!({"id":id,"domain":row.get::<_, String>(0)?,
                        "started":row.get::<_, String>(1)?,"status":row.get::<_,String>(2)?}))
            },
        )
        .optional()
        .map_err(err)?
    else {
        return Ok(None);
    };
    let mut stmt = transaction
        .prepare(
        "SELECT CASE WHEN u.payload IS NULL THEN e.payload ELSE json_remove(e.payload, '$.data') END,
                u.payload FROM events e
         LEFT JOIN unified_fragments u ON u.run_id=e.run_id AND u.sequence=e.sequence
         WHERE e.run_id=? ORDER BY e.sequence",
        )
        .map_err(err)?;
    let rows = stmt
        .query_map([id], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?))
        })
        .map_err(err)?;
    let rows = rows
        .map(|row| {
            let (event, fragment) = row.map_err(err)?;
            Ok((
                serde_json::from_str(&event).map_err(err)?,
                fragment
                    .as_deref()
                    .map(serde_json::from_str)
                    .transpose()
                    .map_err(err)?,
            ))
        })
        .collect::<Result<Vec<_>>>()?;
    Ok(Some((run, rows)))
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
        let at = "2026-11-30T12:00:00Z";
        let legacy = database(&path).unwrap();
        legacy
            .execute_batch(include_str!("../../storage/migrations/0001_initial.sql"))
            .unwrap();
        legacy
            .execute(
                "INSERT INTO runs VALUES ('legacy','example.com',?,'completed')",
                [at],
            )
            .unwrap();
        let legacy_event = json!({"id":"legacy","sequence":1,"stage":"DNS","status":"completed","at":at,"data":{"source":"old fixture"}});
        legacy
            .execute(
                "INSERT INTO events VALUES ('legacy',1,?)",
                [legacy_event.to_string()],
            )
            .unwrap();
        drop(legacy);
        initialize(&path).unwrap();
        assert_eq!(events(&path, "legacy").unwrap(), [legacy_event]);
        assert!(
            snapshot_rows::<Value>(&path, "legacy").unwrap().unwrap().1[0]
                .1
                .is_none()
        );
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
                (stage == "DNS").then_some(&json!({"test":"projection"})),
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
        let (_, rows) = snapshot_rows::<Value>(&path, "finished").unwrap().unwrap();
        assert_eq!(rows[1].1, Some(json!({"test":"projection"})));
        assert!(rows[1].0.get("data").is_none());
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn sidecar_failure_rolls_back_legacy_event_on_fresh_database() {
        let path =
            std::env::temp_dir().join(format!("rscope-rollback-{}.sqlite", std::process::id()));
        initialize(&path).unwrap();
        let at = "2026-11-30T12:00:00Z";
        create_run(&path, "run", "example.com", at).unwrap();
        let db = database(&path).unwrap();
        db.execute_batch(
            "CREATE TRIGGER reject_fragment BEFORE INSERT ON unified_fragments
                         BEGIN SELECT RAISE(ABORT, 'fixture failure'); END;",
        )
        .unwrap();
        let event = InvestigationEvent {
            version: 1,
            id: "run",
            sequence: 1,
            stage: "DNS",
            status: "completed",
            at: at.into(),
            data: json!({}),
        };
        assert!(persist_event(&path, &event, Some(&json!({}))).is_err());
        assert!(events(&path, "run").unwrap().is_empty());
        drop(db);
        std::fs::remove_file(path).unwrap();
    }
}

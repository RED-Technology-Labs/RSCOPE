BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS unified_fragments (
  run_id TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (run_id, sequence)
) WITHOUT ROWID;
PRAGMA user_version=2;
COMMIT;

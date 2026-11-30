BEGIN;
CREATE TABLE runs(id TEXT PRIMARY KEY, domain TEXT, started TEXT, status TEXT);
CREATE TABLE events(run_id TEXT, sequence INTEGER, payload TEXT, PRIMARY KEY(run_id, sequence));
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT);
PRAGMA user_version=1;
COMMIT;

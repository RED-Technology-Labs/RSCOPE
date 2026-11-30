# ADR 0001 | Local event-backed evidence

Accepted. Persist collection events in SQLite before publishing them over Tauri. This supports offline inspection, replay and failure recovery with one source of truth. Derive entity relationships from evidence and keep the schema compatible with existing snapshots.

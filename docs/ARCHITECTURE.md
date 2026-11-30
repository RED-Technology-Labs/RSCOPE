# Architecture

Tauri hosts React and TypeScript. The app registry wires workspaces to their inspector and activity panels. Zustand keeps active run data and stable tab metadata. The workspace service owns navigation and saved evidence reads. JSON and topology tabs carry the selected run ID and load it from SQLite after restart.

Thin IPC commands delegate collection orchestration to `investigation.rs`, network access and validation to Rust, and persistence to `storage.rs`. The orchestrator validates the hostname, starts bounded concurrent collectors and handles cancellation. SQLite persists each event before Tauri publishes it to React. Schema revision 1 maintains settings, run summaries and versionable events. Restart marks an abandoned run interrupted.

The UI projects evidence into headers, activity, inspector and graph nodes. Scene code handles geometry, materials, camera and selection. Geographic and logical views use the same investigation data. Views never call collection endpoints.

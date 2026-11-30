# Architecture

Tauri hosts a React/TypeScript desktop shell with a workspace registry, Zustand state and shared layout. IPC commands open, cancel and read investigations and settings. Rust validates domains and orchestrates bounded concurrent collectors. Collectors own network access and return evidence. SQLite stores the ordered event stream before Tauri emits each event. React projects that stream into the inspector, timeline, globe and history.

Presentation depends on typed event data and has no direct access to collector endpoints. The Rust collector module is the current engine boundary. SQLite schema revision 1 uses `PRAGMA user_version` and retains settings, runs and events. Interrupted runs are marked during startup.

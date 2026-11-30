# Folder structure

```text
src/
  app/                      Workspace identity and IPC-backed navigation
  features/
    explorer/               JSON tree and serialization worker
    history/                Saved runs and snapshot comparison
    infrastructure/         Evidence-to-topology projection and workspace
    investigation/           Live stages, evidence projection and activity
  scene3d/                   Globe, vector boundaries, offline labels, isometric scene
  ui/                        Shared workspace controls and theme
src-tauri/
  src/
    main.rs                  Desktop setup and thin IPC commands
    investigation.rs         Run orchestration and publication
    sources.rs               Network collectors
    storage.rs               SQLite schema and evidence persistence
  capabilities/              Desktop IPC permissions
  icons/                     Windows icon
scripts/                     Evidence tests and desktop smoke checks
docs/                        Engineering and product guides
  decisions/                 Architecture decision records
```

Keep npm and Tauri entry points at the repository root while they serve one application. Add workspace packages and Rust crates when separate consumers justify the boundaries.

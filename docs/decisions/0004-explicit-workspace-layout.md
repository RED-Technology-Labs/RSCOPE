# ADR 0004 | Explicit application roots

Accepted. Vite serves ui/ and the desktop CLI runs from platform/. The root Cargo workspace names the platform binary, engine libraries and build script explicitly. Reusable engines belong in named module directories.

The Tauri product identifier, application data directory, database filename and initial schema are unchanged. The repository migration therefore needs no data relocation. The bootstrap SQL is versioned under storage/migrations/.

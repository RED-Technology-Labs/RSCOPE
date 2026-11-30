# Folder structure

```text
src/                 React, Zustand, styles and Three.js
src-tauri/
  src/               Tauri commands, Rust orchestration and collectors
  capabilities/      Desktop IPC permissions
  icons/             Windows icon
scripts/             Desktop smoke checks
docs/                Architecture, product and engineering guides
  decisions/         Architecture decision records
```

Keep the npm and Tauri entry points at the repository root while they serve a single application. Introduce apps or crates when there are independently reusable packages. Grow frontend folders around app composition, feature views and scene systems.

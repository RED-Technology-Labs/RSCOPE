# Repository structure

```text
ui/                           Vite root and React entry point
  app/                       Product navigation catalog and stable tab identity
  components/                Reusable interface controls
  features/                  Investigation, infrastructure, history and JSON views
  hooks/                     Toolbar and scroll feedback
  layout/                    Desktop shell and workspace composition
  scene3d/                   React Three Fiber renderers
  services/                  Workspace and IPC operations
  stores/                    Zustand workspace state
  styles/                    Theme and shared styling
platform/                    Tauri manifest, capabilities and explicit binary entry
  commands/                  Investigation orchestration and event dispatch
modules/
  core-types/                Shared TypeScript evidence contract
  domain-investigation/      Rust collectors and TypeScript evidence projection
  globe-engine/              Geography functions and GeoIP projection
  infrastructure-engine/     Logical topology projection
  timeline-engine/            UI-independent event timeline projection
  storage-engine/            SQLite and schema initialization
storage/migrations/           SQL schema revisions
assets/geography/            Offline place labels
scripts/                     Tauri wrapper and automated checks
docs/                        Engineering guides, decisions and design screenshots
```

The root Cargo workspace shares one lockfile. Vite serves ui/ and writes dist/ at the repository root. The npm wrapper runs the Tauri CLI in platform/. Add directories when they have a working responsibility.

Audit evidence, coverage and next-phase requirements are recorded under docs/audits/. Local HTTP fixtures and SQLite regression tests are owned by their Rust engine modules.

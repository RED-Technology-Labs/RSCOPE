# RSCOPE agent instructions

Read this file before editing, then read the relevant guides in [docs](docs/ARCHITECTURE.md).

- Preserve working workflows, modular boundaries and the charcoal design system. Make focused changes and avoid unnecessary rewrites.
- Keep React views separate from IPC, state transitions and evidence transformation. Use typed contracts and test meaningful behavior.
- Keep Tauri commands thin. Put Rust collection and validation in engine modules and persistence behind storage APIs.
- Keep Three.js scenes independent of collection. Budget rendering work, dispose resources and respect reduced motion.
- Preserve timestamps, sources, status and uncertainty. Keep persisted events backward compatible and distinguish observed data from inferred relationships.
- Treat input, network data and stored evidence as untrusted. Keep credentials, private evidence and databases out of Git. Preserve public-address checks and request limits.
- Run relevant builds and tests, document behavior and architecture changes, and report verification accurately.
- Use Conventional Commits and push verified checkpoints when requested. Preserve unrelated work and branch history.
- Keep authored files out of generic source directories. Put React in ui/, Tauri adapters in platform/, and reusable engines in modules/. Declare explicit Cargo target paths.

## Feature screenshots and demos

- As part of the finishing `chore` commit on `dev` for a completed feature, add its screenshots to `docs/screenshots/`, named `YYYY-MM-DD-feature-name.ext` using the screenshot date (for example, `2026-11-30-globe-view.png`).
- In that same commit, add a simple ~30-second screen recording showing the feature in use to `docs/videos/`, keep the file small, and name it `YYYY-MM-DD-feature-name.mp4` or another compact video format.
- These media files must be on `dev` before it is merged to `main`; do not wait for the merge or release. For a dev.to release post, use the newest-dated screenshots and link to their GitHub images.

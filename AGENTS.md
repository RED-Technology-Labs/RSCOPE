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

## Versioning and alpha releases

- In the finishing `chore` commit on `dev`, bump the version by 0.0.1 (patch only, for example 0.1.6 to 0.1.7). Do not bump minor or major unless the user asks.
- Update the version in that same commit in `package.json`, `package-lock.json`, `platform/Cargo.toml`, `platform/tauri.conf.json` and the `rscope` package entry in `Cargo.lock`. These files keep the plain `X.Y.Z` number.
- R-SCOPE is still alpha. Show `-alpha` after the version in the app (footer in `ui/layout/App.tsx`), the git tag (`vX.Y.Z-alpha`) and the GitHub Release (title `R-SCOPE vX.Y.Z-alpha`, marked pre-release). Drop the suffix only when the user says the project is out of alpha.
- `.github/workflows/release.yml` does not bump versions. After `dev` is merged to `main` it reads the version from the files, creates the `vX.Y.Z-alpha` tag and pre-release, and builds the installers. It skips the release if that tag already exists, so a merge without a version bump does not release.

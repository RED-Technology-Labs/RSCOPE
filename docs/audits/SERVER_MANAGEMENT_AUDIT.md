# Server management audit

Audit of the server-management, infrastructure and observability features at `dev` commit `d55c16f` (v0.1.7). Every row was checked against the code, not against chat or older audits. Status values are **done**, **partial**, **missing**, **broken** and **not verified**.

## Summary

R-SCOPE has no server-management capability today. There is no SSH client, no server profile, no remote command, no agent, no remote file browser and no host telemetry anywhere in `ui/`, `modules/`, `platform/` or `storage/`. The only Tauri commands are the domain-investigation, history, preferences, GeoIP and location handlers registered in `platform/main.rs`. The "Infrastructure" route in the app is the *Investigation topology*, a logical graph projected from domain evidence. The primary **Infrastructure**, **Network**, **Security** and all **Observability** sidebar entries are `coming-soon` preview dialogs.

## Feature table

| Area | Feature | Status | Evidence | Needed next |
| --- | --- | --- | --- | --- |
| Infrastructure workspace | Primary Infrastructure module (server list and detail) | missing | `ui/app/product-navigation.ts` declares `future('infrastructure', …)` with `status: 'coming-soon'` and `destination: 'planned:infrastructure'`. `scripts/navigation.test.mjs` (*primary navigation has unique product destinations and explicit availability*) asserts the catalog shape only. | Register a real workspace route, then flip availability (see `docs/NAVIGATION_ARCHITECTURE.md`, "To promote a future module"). |
| Infrastructure workspace | Investigation topology (route `Infrastructure`) | done | `ui/features/infrastructure/Infrastructure.tsx`, `IntelligenceGraph.tsx`, `modules/infrastructure-engine/graph.ts`, `ui/scene3d/IsometricScene.tsx`. `workspaceLabel()` renames it "Investigation topology". Domain evidence only, not hosts. | None for server management. Keep the route ID stable for saved tabs. |
| Infrastructure workspace | Server inventory persistence | missing | `storage/migrations/0001_initial.sql` and `0002_unified.sql` define only `runs`, `events`, `settings` and `unified_fragments`. `modules/storage-engine/lib.rs` has no host or profile API. | Additive migration `0003` for server profiles and inspection snapshots, plus a storage API. |
| SSH inspector | SSH transport (system OpenSSH or crate) | missing | No `ssh`, `russh`, `ssh2` or `thrussh` usage in Rust or TS. `platform/Cargo.toml` and `modules/*/Cargo.toml` have no SSH dependency. | Choose a transport. The Windows OpenSSH client (`C:\Windows\System32\OpenSSH`) and Linux OpenSSH are present on typical targets. `docs/ARCHITECTURE.md` does not mention SSH, so record the choice in a new ADR under `docs/decisions/`. |
| SSH inspector | Key-only auth, ssh-agent, no stored passwords | missing | No credential code. `docs/SCOPE_AND_SECURITY.md` requires OS-backed credential storage if integrations are added. | Profiles store a key *path reference* only. Needs owner approval before storing any credential. |
| SSH inspector | known_hosts verification and changed-key prompt | missing | No host-key code. | `StrictHostKeyChecking=yes` against a managed known_hosts file, with an explicit first-connect fingerprint confirmation in the UI. Never auto-accept a changed key. |
| SSH inspector | Server profiles (name, host, port, user, key ref) | missing | No type in `modules/core-types/` and no table. | Typed contract in `modules/core-types`, Rust validation in a new engine module. |
| SSH inspector | Read-only command allowlist with timeouts and output caps | missing | No remote execution code. | A fixed allowlist in a new `modules/server-inspection` crate. Each entry has a timeout and a byte cap, and no user input is interpolated. Unit tests are required. |
| SSH inspector | Facts: OS/kernel, uptime, CPU, memory, disks, interfaces, processes, systemd, Docker, DB presence, log tails | missing | No parsers or fixtures. | One parser and one fixture per command. Record "requires elevation" instead of using sudo. |
| SSH inspector | Provenance per value (source command, collection time) | missing | The provenance model exists for domain evidence (`docs/DATA_MODEL.md`, `schemas/investigation.schema.json`) but is not applied to hosts. | Reuse the observation fields (`source`, `collected_at`, classification `observed`). |
| SSH inspector | Integration tests against a disposable sshd | not verified | No test harness exists, and Docker is not installed on the audit machine. | Add a container-based test that is skipped unless `RSCOPE_SSH_TEST_HOST` is set, and run it in CI on Linux. |
| Navigation into a remote host | Remote file browser (list, metadata, capped text read) | missing | No code. | Read-only listing via allowlisted `ls`/`stat` variants with path validation. |
| Navigation into a remote host | Confirmation path for writes, deletes and restarts | missing | No code. | Build and test the confirmation UI before any write command exists. Adding write capability needs owner approval. |
| Navigation into a remote host | Interactive terminal | missing | No code. | Optional. Must sit behind an explicit, clearly labelled toggle. |
| Agent | Local or remote server agent | missing | No agent binary, crate or protocol. Mentioned only as a planned capability in `ui/app/product-navigation.ts` (`'SSH connections and remote agents'`, `'Integrations and agent extensions'`) and `docs/ROADMAP.md` ("Local or remote server agents require separate authorization and transport design"). | Out of scope for Phase 1. Requires a transport and authorization design first. |
| Security | Security workspace (findings, exposure, risk) | missing | `future('security', …)` coming-soon entry. The README states vulnerability intelligence is "not built". | Defensive advisory import (see `docs/RSCOPE_EXECUTION_STATUS.md`). |
| Security | Public web exposure for the observed origin | partial | `modules/domain-investigation/unified.rs` derives service entities from recorded HTTP responses. Test `mail_and_observed_web_exposure_keep_independent_evidence`. Recorded as PARTIAL in `docs/audits/INTERNET_INTELLIGENCE_FINAL_AUDIT.md`. | Domain scope only. It is not a host or port inventory. |
| Security | Scope enforcement for authorized assessment | missing | `docs/SCOPE_AND_SECURITY.md` keeps "Authorized assessment" disabled. Public-address checks exist for domain collection (`sources.rs`, test `extracts_only_public_web_references`). | SSH targets are usually private addresses. The current public-only policy blocks them, so a separate owner-approved scope policy is needed before connecting. |
| Observability | Monitoring, Performance, Topology, Alerts workspaces | missing | `future('monitoring' \| 'performance' \| 'topology' \| 'alerts', …)` coming-soon entries. No scheduler (ROADMAP item 2) and no telemetry storage. | Bounded scheduler and retention rules first (ROADMAP items 2 and 5). |
| Observability | Retention rules for host data | missing | `docs/DATA_MODEL.md` defines no retention. `docs/SCOPE_AND_SECURITY.md` says "Define retention, deletion and backup ownership before storing unattended telemetry." | Write retention rules into `docs/DATA_MODEL.md` before Phase 1 persists inspection results. |

## Findings that affect the plan

1. **SSH targets conflict with the public-address policy.** `docs/SCOPE_AND_SECURITY.md` denies private, loopback and link-local destinations in the public profile, and keeps authorized assessment disabled. Most servers a user manages over SSH are private. Phase 1 needs an explicit "owner-managed server" scope class that the owner approves.
2. **No retention rules exist.** The Phase 1 brief says to follow the retention rules in `docs/DATA_MODEL.md`, but there are none. They must be written first.
3. **The architecture docs say nothing about transport.** The SSH choice needs an ADR. The system OpenSSH client keeps the dependency surface small and is available on Windows 10+ and Linux.
4. **CONTRIBUTING.md says to branch from `main`.** AGENTS.md, the default branch (`origin/HEAD -> origin/dev`) and the working practice all use `dev`. This conflict is flagged, not changed, pending owner approval.
5. **The release workflow publishes automatically.** `.github/workflows/release.yml` creates the `vX.Y.Z-alpha` tag and a published (non-draft) pre-release on every push to `main` whose version has no tag yet. A draft-first release, or a tag created after review, would need a workflow change.
6. **Two version-bump rules conflict.** AGENTS.md bumps the version in the finishing `chore` commit on `dev` before merging. A bump made after merging to `main` would require a second PR. One rule has to win.
7. **The tracker is stale.** `docs/RSCOPE_EXECUTION_STATUS.md` says "Keep version 0.1.6" while the code is at 0.1.7, and its baseline commit `5a8856b` is old.
8. **`origin/main` is not an ancestor of `origin/dev`.** The PR #5 merge commit `2170699` exists only on `main`.

## Checks run on this machine

Windows 11, Rust 1.99.1, Node 26.12.1, OpenSSH 10.6p1. These are baseline checks at `d55c16f`, before any server-management code.

| Check | Result |
| --- | --- |
| `cargo fmt --all -- --check` | pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | pass |
| `cargo test --workspace` | pass. 18 passed (16 domain, 2 storage) and 1 ignored: `rejects_untrusted_tls_fixture` needs the local HTTPS fixture from `scripts/audit-tls-fixture.py`. |
| `node --test scripts/evidence.test.mjs scripts/timeline.test.mjs scripts/navigation.test.mjs` | pass, 6 of 6, after `npm ci` |
| `npm run build` (`tsc --noEmit && vite build`) | pass, after `npm ci`. Vite warns about the `"use client"` directive in `lucide-react`. |

Without `npm ci`, both frontend checks fail with `ERR_MODULE_NOT_FOUND` or "`tsc` is not recognized". That is an environment precondition, not a code fault.

## Not verified

- Any SSH behavior. No code exists to run.
- Integration against a disposable sshd. Docker is not installed on the audit machine.
- Desktop smoke test (`scripts/desktop-smoke.mjs`) and the Windows installer. A release build was not produced for this audit.
- Linux and macOS packaging. These run in CI only.

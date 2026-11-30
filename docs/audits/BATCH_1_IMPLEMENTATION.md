# Batch 1 implementation and validation

Baseline `93a97ad` on `main`, with a clean working tree. The audit inspected the six existing Rust collector stages, their Tokio coordinator and cancellation, SQLite persistence and existing React evidence bindings. Phase 0's provider registry, scheduler extraction, graph projections and complete interchange were proposals. The existing events and persisted run list were the compatibility boundary.

## Implementation

| Files | Change |
| --- | --- |
| `modules/domain-investigation/unified.rs`, `unified/tests.rs`, `lib.rs` | Typed fragments, canonical entity keys, evidence references, correlation and deterministic snapshot. Legacy and persisted fixtures use the same projection. |
| `modules/domain-investigation/sources.rs`, module Cargo manifest and lockfile | Preserve bounded resolver JSON, HTTP exchange time and allowed redirect metadata, and hash DER leaf certificates using the already locked ring dependency. No network requests were added. |
| `modules/storage-engine/lib.rs`, `storage/migrations/0002_unified.sql` | Revision 2 adds a run-and-sequence-keyed sidecar. Writes and run updates share the existing event transaction. Reads use one consistent single-run query. Revision 1 rows remain intact. |
| `platform/commands/investigation.rs`, `platform/main.rs` | Project before committing and publishing. Expose a read-only snapshot command using a blocking worker. Preserve the existing parallelism and cancellation. |
| `modules/core-types/investigation.ts`, `ui/services/workspace.service.ts` | Typed frontend adapter. Current workspaces keep using the legacy evidence feed. |
| `scripts/desktop-smoke.mjs` | Verify observed DNS and HTTP, certificate correlation and equality after reopening the saved run. |
| Architecture, data model, roadmap and ADRs 0007 and 0009 | Record the implemented boundary and deferred features. |

## Limits and remaining work

Registration, Hosting, Certificates (CT) and Mail keep their legacy evidence and lifecycle statuses. Batch 1 normalizes DNS and Web, including measured peer TLS and current asset-based technology indicators. Response headers and raw evidence remain in the authorized local profile and are referenced by run and event. Historical URLs and fingerprints cannot be reconstructed if their collectors omitted them. A trusted connection with a recorded leaf is scoped to that exchange. A failed TLS handshake yields a request error without certificate identity. The existing client does not expose negotiated TLS protocol or comprehensive certificate-chain details.

The snapshot currently materializes a single investigation. Future work includes paging, cursor replay, durable job ownership, broader typed collectors and portable export/import with secret filtering. This batch does not enable additional network collection or change workspace visuals.

## Verification

| Check | Result |
| --- | --- |
| `cargo fmt --all -- --check` and `cargo clippy --workspace --all-targets -- -D warnings` | Passed. |
| `cargo test --workspace` | 10 passed, one opt-in TLS test selected separately. The suite covers fixture parity, IPv4 and IPv6, conflicting TTLs, DNS outcomes, HTTP policy redirects, TLS handshake timeout, partial results, cancellation snapshots, migration, duplicate run IDs and atomic rollbacks. |
| `python scripts/audit-tls-fixture.py --openssl <Git for Windows OpenSSL>` | One passed. The collector rejected the untrusted loopback certificate. |
| `node --test scripts/evidence.test.mjs scripts/timeline.test.mjs scripts/navigation.test.mjs` | Five passed. |
| `python scripts/validate-investigation-schema.py` | Passed with the existing schema fixtures, including 5,000 entities and invalid cases. This is a contract shape check. |
| `npm run tauri -- build --debug --no-bundle` | Passed, including the production TypeScript/Vite build. Existing bundle-size, dependency directive and GNU linker manifest warnings remain. |
| `node scripts/desktop-smoke.mjs` | Passed in an isolated Windows profile. Verified live DNS, HTTP and peer leaf evidence, duplicate execution rejection, stored snapshot equality across a process restart, IDN cancellation, NXDOMAIN, and existing evidence and navigation workflows. The optional CT source timed out and the run preserved all successful results. |

All 15 Batch 1 acceptance criteria passed within the scoped normalization and compatibility work. The desktop smoke was automated. No separate manual visual inspection was performed.

# Domain Investigation audit

## Scope and finding

Reviewed the Windows desktop shell, workspace navigation, JSON explorer, IPC and event delivery, Rust input validation and source adapters, SQLite migration and snapshots, and the geographic, logical and timeline projections. Audit baseline was `8db688e`. This phase stabilizes existing domain collection. Infrastructure Discovery and Monitoring remain a design exercise.

Suitable for continued desktop development and supervised public-domain investigations after the checks below. Public sources and local resources can still fail independently. Operational monitoring needs a stronger event contract, bounded storage and an unattended scheduler.

## Coverage

| Area | Implementation and evidence | Remaining limitation |
| --- | --- | --- |
| Input and lifecycle | Rust normalizes case, whitespace, trailing root dots, Unicode separators and IDNs. A single active job owns its cancellation token. Desktop exercises malformed input, Unicode normalization through IPC, cancellation and reopen. | Consecutive completed investigations are intentionally separate immutable snapshots. No unattended retry policy. |
| Recursive DNS | Google and Cloudflare query A, AAAA, CNAME, MX, NS, TXT, SOA and CAA. PTR is collected per selected public IP. DNS parsing tests preserve each answer type and TTL and cover NXDOMAIN, no records, resolver errors and malformed responses. | Resolver perspectives can disagree and cache records. The live test does not require every record type to exist. |
| Address intelligence | The header projects observed IPv4 and IPv6 answers. Hosting and Web share one bounded Google public-address lookup. Hosting requests PTR, RIPEstat origin ASN/prefix and ipwho.is approximate geography/organization. | Enrichment is limited to six addresses. Coverage, conflicts and source freshness vary. Geographic marks are estimates; arcs have no measured network-route meaning. |
| HTTP and HTTPS | Verify peer TLS, pin public DNS addresses and bound each request, each chain and optional body samples. Preserve observed hops and headers when a subsequent request or body stream fails. Local tests cover blocked redirects, timeout and refused connection. | No cross-host fetches, authenticated crawl or non-web protocols. HTTP status is evidence even for 4xx/5xx. |
| TLS and CT | HTTPS leaf subject, issuer, SAN, validity dates, key metadata and observation-time validity are captured. CT queries crt.sh and resolves a bounded subset of names when reachable. | No certificate chain, protocol enumeration, revoked-certificate report or unverified leaf retrieval after a failed handshake. A self-signed, untrusted leaf was rejected by the loopback TLS test. A separately expired certificate was not exercised. |
| Technology and proxy | Parsed script/stylesheet references support indicative product clues. Selected response headers are observed signals. Fixture excludes markup comments, navigation links and lookalike CDN hostnames. | An indicator does not establish a deployed component, version, vulnerability or origin IP. |
| Mail and additional intelligence | MX and TXT queries cover base, DMARC, MTA-STS and TLS-RPT names. RDAP and passive CT are implemented. | DNS observations do not validate mail policy or show DKIM without a selector. Active service discovery, security scanning, passive DNS history and host monitoring are absent. |
| Storage | SQLite migration 1, WAL, ordered event streams, transactionally updated run summary, duplicate ID handling and restart recovery. Tests cover reopen and historical evidence. | Stage payloads are JSON rather than normalized entities. Startup marks abandoned runs interrupted in history; it does not synthesize old stage events. |
| Shell and evidence | Desktop checks command palette, tab deduplication and close actions, stage/graph Inspector selection, terminal panels, scroll idle, JSON tree/search/format/raw, saved views and restart. | Clipboard export and oversized-history behavior were code-reviewed. No automated accessibility conformance suite. Mounted workspace-local camera and playback settings can reset on tab switch. |
| 3D and replay | Windows renders interactive geographic and isometric scenes. Tests exercise orbit, zoom levels, logical node selection and timeline replay. 2D is the timeline default with a 3D view using the same stored events. | Graph data is projected from domain evidence. Future host/service edges require measured or explicitly inferred relationship records. Timeline grouping shows parallel collection, not causal dependency or a request trace. |

## Defects addressed

- DNS now records distinct outcomes for successful answers, no data, NXDOMAIN, resolver failure and request failure. The Inspector renders empty outcomes and error details.
- Hosting and Web share one run-scoped address result. The public IPv4 filter now treats the actual documentation subnet as reserved.
- Collector tasks have a 45-second deadline. Cancellation waits for collector tasks to stop, persists terminal stage events and releases the run lock before delivering its terminal event. Collector task failures retain their stage identity and use a distinct failed state. The overall completion state summarizes collector availability rather than asserting that a hostname exists.
- Partial HTTP evidence survives a failed follow-up or body read. Allowed redirect status codes and policy-stopped redirects are explicit.
- Asset-reference technology detection replaces substring-only assertions. Verified leaf evidence includes validity at observation time.
- The frontend ignores a terminal event for a different active ID and reconciles its final list from SQLite. Orphan or post-terminal event inserts are rejected.
- Closed evidence sections render their contents on demand. Inspector overview displays run state and observed address count.

## Sidebar

| Destination | Responsibility |
| --- | --- |
| Investigation | Public domain entry, collectors and evidence |
| Globe | Geographic evidence with independent camera controls |
| Infrastructure | Logical topology of the observed investigation |
| 3D Timeline | Recorded event playback in 2D or 3D |
| History | Saved runs, evidence and snapshot comparison |
| Settings | Application preferences |

Each primary destination has a distinct icon. JSON remains accessible from a run and the palette. Legacy Overview preferences resolve to Globe. Planned entries with duplicate meanings or icons are removed from navigation. DNS, mail, TLS and HTTP remain collector views within Investigation.

## Verification and resource limits

| Command | Result |
| --- | --- |
| `cargo fmt --all -- --check` | Passed |
| `cargo clippy --workspace --all-targets` | Passed |
| `cargo test --workspace` | Seven passed. The loopback TLS test is opt-in. |
| `python scripts/audit-tls-fixture.py --openssl <path>` | Passed with Git for Windows OpenSSL. The ephemeral listener bound only to loopback and removed its key and certificate. |
| `node --test scripts/evidence.test.mjs scripts/timeline.test.mjs` | Four passed |
| `npm run tauri -- build --debug --no-bundle` | TypeScript, Vite and Windows desktop executable built. The existing GNU linker manifest warning remains. |
| `node scripts/desktop-smoke.mjs` | Passed after rebuilding. Live data came from example.com with multiple IPv4 and IPv6 addresses. The run returned DNS, Web and verified TLS leaf, Mail, Hosting and Registration evidence. The CT collector timed out in the final run. |

The Windows test rejected malformed input and a duplicate in-flight request, cancelled an IDN investigation and verified the punycode and terminal stage states, exercised NXDOMAIN on a generated nonexistent name under iana.org, and reopened and replayed a persisted snapshot after restart. Local HTTP fixtures verified policy-stopped redirect handling, timeout and refused connection. DNS type coverage beyond the live answers is parser fixture coverage. There is no configured frontend lint script.


DNS and provider calls share an eight-request semaphore. Direct web probes use at most two concurrent chains per run, with the robots check after them. Requests and collectors have independent timeouts and bounded response bodies. HTML sampling is limited to 256 KiB and per-selector references are bounded. Closed Inspector sections no longer recursively mount descendants. The JSON tree paginates rendered entries and uses a worker for serialization, although searches still traverse the input and clipboard/export serialize on the main thread. The globe uses capped DPR and label detail, and workspace switching removes the canvas.

One WebView sample after live collection showed about 31.5 MiB of used JavaScript heap, 1,095 DOM nodes and 1.73 seconds of cumulative main-thread task time since enabling the metric. This sample excludes native process and GPU memory. The audit used a short Windows workflow rather than a long-run memory or CPU benchmark. SQLite reads a full run and history query results are unpaginated. A large sustained workload needs query indexes, pagination, retention and renderer profiling before any production claim. A second process opening the same profile can interrupt a running job at startup; single-instance ownership or explicit leases and disk-failure recovery are still needed.

## Next phase

1. Define typed entity IDs, source observations, relation evidence, provenance kinds and time semantics. Distinguish observed, measured, inferred, estimated and simulated records explicitly. Current implied labels and per-collector fields need typed enforcement.
2. Extract run scheduling, cancellation and per-collector budgets from the Tauri adapter. Add sequence checkpoints, bounded queues, idempotent delivery and schema evolution for replay. Keep the domain DNS, RDAP, CT and web adapters in the domain engine.
3. Extend storage with indexed snapshots and time-series/log retention. Preserve chronological source evidence and avoid rewriting history.
4. Define authenticated, opt-in local Linux/Windows collectors for identity, CPU/memory, disk, network interfaces, process and service inventory, containers and database metadata. Set explicit permissions and minimize collection. SSH and remote agents are later transport options and need key custody, authorization and trust boundaries.
5. Introduce health checks, sample aggregation, logs, traces and alerts using the common contract. Agents additionally need registration, capabilities, heartbeat, authenticated transport and revocation before data reaches the event bus.
6. Reuse the geographic canvas, topology renderer, timeline projection and Inspector through typed adapters. Present network and service relations only when supported by evidence.

## Priorities remaining

1. Expand provider-specific error and larger storage/replay fixtures. Define ownership and crash recovery for multiple processes sharing a profile.
2. Paginate history and profile memory, timeline rendering and JSON export for large datasets.
3. Establish a durable event contract and bounded collector abstraction before infrastructure monitoring.

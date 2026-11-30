# Unified intelligence architecture

This document defines the Phase 0 proposal. Batch 1 implements the DNS and Web normalization bridge, atomic persistence and a referenced snapshot. See the [Batch 1 implementation audit](audits/BATCH_1_IMPLEMENTATION.md) for current coverage.

The live adapter still owns the existing Tokio scheduler and publishes the legacy event only after SQLite commits both forms. The domain crate projects typed fragments without a Tauri dependency. A read-only IPC command builds the canonical snapshot off the UI thread. Existing workspaces retain their current evidence bindings while a typed frontend service makes the snapshot available for later consumers.

The contextual 2D topology and JSON Explorer now consume this IPC snapshot. CT, allocation, registration and hosting reuse the same SQLite transaction independently of presentation.

3D topology also uses the snapshot after it loads. Entity selections carry the investigation ID and canonical entity ID. Globe uses canonical IP IDs, and Timeline presents the entities attached to a recorded stage.

One domain submission produces one run ID, policy snapshot, append-only event feed and evidence graph. Use existing module boundaries first. Platform adapts IPC and window events. A runtime-independent orchestrator owns job state. Domain adapters return typed evidence. Storage commits evidence and events. React reads snapshots and paginated projections and owns selection, replay and display state.

## Lifecycle

The remaining steps describe the target architecture, including scheduler extraction, leases, per-task retries and cursors.

1. Normalize the input, record the target and resolve the user's collection policy. Persist the run before dispatch.
2. Plan a dependency DAG. Run DNS, permitted registry and historical lookups independently. Mail policy consumes DNS evidence. Address enrichment consumes admitted DNS answers. User-enabled bounded HTTP/TLS contributes measured response metadata. Technology rules consume existing response evidence without making requests. Newly observed names, hosts and redirects are evidence and do not extend the execution scope.
3. Give each task a stable collector ID and explicit attempt. Limit work per run, per source and globally, including time, response size, concurrent jobs, queued results and total evidence bytes. Retry transient errors only within the original deadline and provider limits. Record skipped dependencies explicitly and keep successful sibling results.
4. Commit normalized observations, correlation edges and the next event together. Enforce a per-run writer lease and unique attempt/result identity. On cancellation, signal tasks, stop admissions, preserve committed results and finalize unfinished stages. On restart, reclaim only expired leases and resume only idempotent tasks against the same policy and provider versions. Otherwise mark interrupted.
5. Notify the UI after commit. Reconnect with a sequence cursor and recover missed events from storage. Seal the result as completed, partial, unavailable, failed, cancelled or interrupted. Derive completeness from admitted task outcomes, not from record count.

## Providers and correlation

Provider registration declares stable ID/version, capabilities, target kinds, typed input/output, rate and timeout limits, network and credentials requirements, license, attribution, availability and error codes. Native, public, local tool, optional API and dataset providers implement one evidence return contract. Local tools require explicit installation, version pinning and least-privilege execution with structured output and bounded resources. Offline import remains a first-class adapter. No commercial provider is on the critical path.

Normalize identities independently of source timestamps. Store disagreement as distinct observations. Use deterministic rule versions and references for correlation. A CDN indicator supports an inferred edge to the edge provider, not an origin assertion. Rule-based technology detection combines headers, parsed metadata, cookie names and known asset references with positive and conflicting signals. Record version ranges only where supported by observations. Treat advisory matches as possible applicability pending independent evidence. See the [data model](DATA_MODEL.md) and [provider catalog](INTELLIGENCE_SOURCES.md).

## Graph and document

Evaluate Cytoscape.js for the proposed 2D view. Feed it a page of typed nodes and edges with clustering, filter, search and explicit neighbor expansion. Reuse Three.js and React Three Fiber for 3D with geometry batching, label budgets and camera focus. Keep layout coordinates in presentation state and never treat a spatial arrangement as evidence.

Use additive SQLite migrations for typed tables. Index run and sequence for replay, run and kind for entity pages, both edge endpoints for neighborhood reads, and entity/source/time for observation history. Deduplicate blob bytes by digest separately from observation identity. Use a stable snapshot watermark for exports. Keep raw payloads out of global React state. Retention and deletion must account for shared blob references and old backups.

2D relationship, 3D relationship, Globe, isometric and timeline views use stable IDs and retain references to the same observations. Graph projections page and aggregate neighbors with visible coverage indicators. Globe pins require coordinates and uncertainty. Isometric groups show logical roles. Timeline consumes persisted sequences, dependency links and recorded timestamps. Replay is a read-only event projection and never dispatches collectors. Selection opens the same inspector across renderers.

Produce a normalized document from a consistent storage snapshot. Complete export embeds all exportable evidence with checksums. Reference and selected exports carry explicit modes and dependency closure. Prepare large exports off-thread and stream to a file. Raw/pretty views, syntax highlighting, tree collapse and path search use indexed or chunked reads. Copy complete and copy selected paths use the same serializer. If a clipboard write exceeds platform limits, report it and provide the complete file without silently truncating.

## Final architecture review

| Question | Answer |
| --- | --- |
| One search? | One run for configured, permitted sources and their available results. Coverage gaps stay visible. |
| Paid API required? | No. Native DNS, bounded measurement and analysis work independently of subscriptions. |
| Public external data? | DNS recursion, registry data, CT history and current routing summaries need reachable sources or cached/imported data. |
| Direct measurement? | Present HTTP responses, timings and the peer TLS certificate require a target connection. |
| Credentials or licensed data? | Broad host history, passive DNS archives, authenticated asset inventories and private telemetry require appropriate access. |
| Unified representation? | Entities, relationships and observations retain distinct sources, confidence and timestamps. |
| Export all results, raw evidence and sources? | Proposed complete JSON contains exportable records, embedded bytes and source metadata. |
| Copy complete JSON? | One action is proposed, subject to clipboard capacity. Current explorer copies legacy evidence. |
| Shared 2D and 3D graph? | Yes, through renderer-independent projections and stable identity. |
| Optional provider failure? | Source-local terminal outcome, partial results and explicit coverage limitations. |
| Authorized scope? | Explicit policy, fail closed, with discovered third parties excluded. See [scope and security](SCOPE_AND_SECURITY.md). |
| Later SSH and observability? | Reuse identity and provenance. Add separately authorized transports and telemetry-specific retention. |
| Refactor next? | Extract typed boundaries from stage strings and provider JSON before moving orchestration. |
| First Phase 1 slice? | Project existing DNS and Web evidence into canonical records and compare against legacy fixtures. |

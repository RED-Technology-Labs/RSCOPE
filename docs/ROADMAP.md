# Roadmap

## Phase 0 and later implementation

Phase 0 defines the [unified architecture](UNIFIED_INTELLIGENCE_ARCHITECTURE.md), [contract](../schemas/investigation.schema.json) and [audit](audits/PHASE_0_ARCHITECTURE_AUDIT.md). Batch 1 implemented the first migration slice and introduced SQLite revision 2. [Batch 1 audit](audits/BATCH_1_IMPLEMENTATION.md)

The expansion adds CT normalization, public IP allocations, a bounded rule set for web headers, and a contextual 2D snapshot graph. [Expansion coverage](audits/INTELLIGENCE_EXPANSION_FINAL_REPORT.md)

The `dev` branch additionally integrates verified TLS names and recorded DNS into the hostname projection, local GeoIP import, canonical graph selection, and generator fingerprints. Public passive DNS provider integration, automated dataset acquisition and broader fingerprint coverage are pending. [Gap analysis](audits/INTELLIGENCE_EXPANSION_GAP_ANALYSIS.md)

| Order | Work and dependencies | Complexity and acceptance |
| --- | --- | --- |
| 1 | Completed. Project DNS and Web evidence into typed fragments beside the legacy feed. Include peer TLS and existing resource-backed technology indicators. | Medium. Old runs open through the legacy path and fixed fixtures match both projections. |
| 2 | Extract scheduling from Tauri once typed results exist. Add an additive storage migration for leases, attempt state, events and resumable cursors. | High. Handle cancellation, disk failure, duplicate dispatch and restart without duplicate observations or false completion. |
| 3 | Index entities and evidence. Version the blob store. Implement import/export after storage snapshots are stable. | High. Validate previous versions, hashes and references, test lossless allowed export/import and bound memory for large files. |
| 4 | Move renderers to shared graph IDs and paginated projections. Add dataset registry and local fingerprint rules after provenance support. | High. Selection and replay agree across views. Distinguish heuristic signals and stale datasets. Profile thousands of entities on Windows. |
| 5 | Add separately scoped infrastructure inventory and observability after authenticated transport, retention and ownership are specified. | High. Test revocation, attribution, data minimization and safe replay before enabling routes. |

## Implemented

Windows desktop, domain collection, DNS address evidence, local history and comparisons, interactive globe, keyboard and context-menu tabs, command palette, evidence-based isometric infrastructure, 3D timeline playback, and JSON inspection.

## Partially implemented

IP and ASN search uses the current run's evidence. Topology includes observed domains, resolvers, addresses and HTTP responses, and indicative proxy evidence. Globe labels use country capital anchors and populated places. TLS covers the peer leaf certificate.

## Planned

Independent IP and ASN collection, server and database inspection, regional boundary layers, wider infrastructure discovery and scenario workflows.

## Blocked

The named reference PNGs are absent from the repository. The four images attached in chat were reviewed. Certificate Transparency evidence depends on crt.sh availability.

The next architecture milestone is a typed and versioned evidence contract, bounded scheduler and storage retention. Local or remote server agents require separate authorization and transport design.

The [product sidebar](NAVIGATION_ARCHITECTURE.md) lists future standalone modules with COMING SOON previews. Investigation topology and Globe are contextual evidence views. Independent Infrastructure, Internet Intelligence and Topology remain planned.

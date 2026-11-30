# Architecture

For the proposed next-phase contract, see the [Phase 0 audit](audits/PHASE_0_ARCHITECTURE_AUDIT.md) and [unified architecture](UNIFIED_INTELLIGENCE_ARCHITECTURE.md).

Tauri hosts React and TypeScript. The app registry wires workspaces to their inspector and activity panels. Zustand keeps active run data and stable tab metadata. The workspace service owns navigation and saved evidence reads. JSON and topology tabs carry the selected run ID and load it from SQLite after restart.

Thin IPC commands and run orchestration live in platform/. The independent domain-investigation Rust crate owns validation and network collection. The storage-engine crate owns SQLite. The orchestrator validates the hostname, starts bounded concurrent collectors and handles cancellation. SQLite persists each event before Tauri publishes it to React. Schema revision 2 maintains settings, run summaries, versionable events and the unified evidence sidecar. Restart marks an abandoned run interrupted.

The UI projects evidence into headers, activity, inspector and graph nodes. Scene code handles geometry, materials, camera and selection. Geographic and logical views use the same investigation data. Views never call collection endpoints.


The dedicated Timeline workspace projects the same versioned event stream into chronological 3D lanes. This projection is independent of React and works on isolated fixtures. Platform startup applies versioned migrations from storage/migrations/ using the existing app-local database path.

The audit identified reusable storage and renderers and domain-bound scheduling and projections. Monitoring requires a typed event and entity contract, bounded ingestion and an independent scheduler. See the [Domain Investigation audit](audits/DOMAIN_INVESTIGATION_AUDIT.md).

The product navigation catalog owns sidebar identity, grouping and availability. The workspace registry owns actual views and stable saved routes. Investigation context tabs resolve pinned run evidence and keep the Investigations section active. See [navigation architecture](NAVIGATION_ARCHITECTURE.md).

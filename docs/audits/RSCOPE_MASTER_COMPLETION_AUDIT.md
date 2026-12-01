# R-SCOPE master audit

Baseline `5a8856b` on `dev`. R-SCOPE 0.1.6 uses a Rust collector, Tauri IPC, React workspaces, SQLite revision 2 and separate geographic, 2D, 3D and timeline projections. Existing changes and release workflows are part of the baseline.

| Workspace | Status | Backend and storage | UI and checks | Next gap |
| --- | --- | --- | --- | --- |
| Domains | PARTIAL | Bounded DNS, RDAP, HTTP/TLS, CT, routing and hosting; versioned SQLite events and snapshot | Investigation, history, graph and dataset controls. Rust, UI and Windows smoke fixtures exist. | Canonical mail, linked public exposure evidence, independent passive DNS, datasets and advisory provenance. |
| Infrastructure | MISSING | No server inventory or authenticated agent transport | Sidebar preview. The registered Infrastructure route represents investigation topology. | Distinct server inventory route and persistent model. |
| Agent | MISSING | No enrollment, transport, retention or telemetry service | No session workflow | Implement a read-only, authorized connection and prove identity, expiry, revocation and reconnect before telemetry. |
| Network | MISSING | Domain relationships exist. Connected network inventory is absent. | Sidebar preview | Inventory authorized assets and import observed relationships. |
| Security | MISSING | No authorized host posture ingestion or advisory store | Sidebar preview | Defensive findings with provenance. |
| Monitoring | MISSING | No time-series storage or ingestion | Timeline is investigation playback | Add bounded time-series ingestion and queries. |
| Performance | MISSING | Web response timings exist per run | No infrastructure performance workspace | Build on measured metrics and separate source coverage. |
| Topology | PARTIAL | Domain graphs share canonical IDs | Contextual visualizations and regression fixtures | Extend topology to explicitly connected hosts. |
| Alerts | MISSING | No rule, lifecycle or delivery persistence | Sidebar preview | Define and validate alert state transitions. |

Public observations and connected telemetry use separate trust boundaries. Service inventory in Domains is limited to recorded evidence. Connected server telemetry requires authorization, authenticated host identity, least privilege and revocation. Workspaces with preview badges do not count as implemented workflows.

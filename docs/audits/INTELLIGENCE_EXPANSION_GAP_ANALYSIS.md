# Intelligence expansion gap analysis

Branch `dev` starts at `f183a0b` and includes `6ef34fe` and `13aabd8`. The first of those implementation commits included dataset commands and initial hostname normalization. The second provided CT, RDAP, routing, fingerprints, 2D topology and a referenced snapshot.

| Requirement | Baseline | Change and acceptance |
| --- | --- | --- |
| Multi-source hostname evidence | CT names and separate recorded DNS/Web payloads | Canonical merges CT, existing DNS answers, and verified leaf SANs. The shared entity must retain per-source observations and address edges. |
| Independent passive DNS and datasets | CT was the only separately queried name index | A second external name index and downloadable discovery datasets remain pending. |
| Wildcard and resolution state | CT wildcard patterns counted separately | Wildcard certificate patterns stay excluded as hostname candidates. DNS-based wildcard classification and independently authorized follow-up measurements remain pending. |
| Local GeoIP | Storage/validation and IPC existed without a settings workflow | Import/update through Settings. Validate publisher SHA-256 and prefix data before atomic activation. Cover IPv4 and IPv6, expiry, corrupt replacement and restart. |
| GeoIP download | No configured licensed source | Supply an independently obtained JSON dataset and checksum. Automated downloads and provider-specific feeds remain pending. |
| Shared identity | Canonical 2D and JSON, separate 3D and Globe IDs | 3D reads the snapshot. 2D/3D and Globe share run-scoped entity selection. Timeline shows canonical entities supported by recorded stage events. |
| Batch 3 fingerprints | Header tokens and observed asset references | Added CMS and e-commerce generator metadata with version evidence and conflict fixtures. Broad technology coverage remains partial. |
| Sidebar | Standalone workspaces marked planned | Contextual Investigation remains the entry point. Collapsed modules, logo and rail toggle are tested against the same rail axis. |

Relevant boundaries are `modules/domain-investigation`, `modules/infrastructure-engine/graph.ts`, `ui/features/investigation`, `ui/features/infrastructure`, `ui/scene3d/Scene.tsx`, and `scripts/desktop-smoke.mjs`.

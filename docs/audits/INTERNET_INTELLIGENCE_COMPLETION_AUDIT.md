# Internet Intelligence completion audit

Baseline `dev` at `6a641d3`. The working tree was clean. Inspected the product navigation and workspace registry, domain collectors, sidecar and event persistence, renderer projections, and desktop regression suite.

| Capability | Baseline | Required work | Final status and evidence |
| --- | --- | --- | --- |
| Domains navigation | Working Investigation route and a separate planned Internet Intelligence entry | Consolidate the entry and preserve saved routes | Implemented. Navigation test covers the single Domains entry and existing route. |
| Overview, DNS and registration | Staged progress, two recursive views, DNS answers and domain RDAP | Group discovery data within Domains | Partial. DNS authority and DNSSEC validation remain limited. |
| Subdomains | CT, recorded DNS and TLS SAN evidence | Preserve per-source and measured versus historical evidence | Partial. External passive DNS and wildcard DNS measurement are absent. |
| IP and routing | A/AAAA, RIR allocation, PTR, GeoIP, RIPEstat prefix and ASN | Dedicated routing and public hosting evidence panels | Partial. Standalone IP input and wider historical routing are absent. |
| GeoIP | Bounded local import, checksum, expiry, atomic SQLite replacement | Surface dataset controls in Domains | Partial. Automated licensed downloads are absent. |
| TLS and fingerprints | Peer leaf, CT, header, metadata and asset indicators | Present HTTP, CDN and certificate evidence in proper sections | Partial. Full chain/handshake and verified WAF identity are absent. |
| Mail | MX and policy DNS records | Preserve actual records and show coverage | Partial. DKIM discovery and transport testing are absent. |
| Connected server | No authenticated SSH or agent transport | Document interface boundary | Missing. Separate Infrastructure workspace owns future connected telemetry. |
| Evidence and visualizations | Stored events, normalized snapshot, Inspector, 2D/3D and globe | Preserve run selection and relationship links | Existing integration, with replay and selection limitations documented below. |
| Sources and datasets | Provenance and recorded errors in snapshot, GeoIP import in Settings | Surface completed source outcomes and dataset management | Partial. Domains surfaces recorded outcomes, referenced observations and manual GeoIP update. Configurable providers, health history and automatic updates are absent. |
| History and interchange | SQLite reopen/compare, JSON referenced export | Integrate history and graph entry points in Domains | Partial. Portable validated import is absent. |

Connected server data requires a separate authorized transport with host identity, least privilege, credential custody and revocation. The Domains workspace presents public observations and ordinary HTTP/TLS evidence from the submitted target. It does not infer internal services, operating system, containers or logs from that evidence.

The workspace phase adds routing, hosting, CDN signal, source and dataset, graph, and history sections using existing collectors, SQLite snapshots and views. Mail tries the existing secondary resolver when the first resolver fails every policy lookup and keeps both sets of source outcomes.

Validation passed 17 Rust tests, six JavaScript tests, Clippy and the TypeScript/Vite build. The Windows production executable linked, but the normal output path was locked by a running application. The smoke attempt using the alternate executable timed out opening WebView. The new Domains interactions have not passed desktop smoke verification. Use `npm run tauri -- dev` for interactive testing from the repository root.

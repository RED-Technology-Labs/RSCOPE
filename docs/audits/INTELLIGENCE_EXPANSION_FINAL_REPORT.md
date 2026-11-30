# Intelligence expansion status

| Capability | Status | Evidence |
| --- | --- | --- |
| Internet intelligence | Partial | [Batch 2 notes](BATCH_2_IMPLEMENTATION.md) |
| Subdomain discovery | One passive source | CT names, timestamps and certificate IDs |
| RDAP | Domain and IP | IANA bootstrap and HTTPS registry evidence |
| ASN and BGP | Limited | RIPEstat origin ASN and covering prefix |
| GeoIP | Estimated | Existing ipwho.is lookup and globe markers |
| CDN detection | Indicative | Existing proxy headers and bounded self-reported product rules |
| Technology fingerprinting | Partial | [Batch 3 notes](BATCH_3_IMPLEMENTATION.md) |
| 2D graph | Implemented | Snapshot nodes, evidence edges, filters and Inspector |
| 3D graph | Existing | Event-based isometric topology |
| Globe | Existing | Approximate IP positions |
| Timeline | Existing | Recorded collector stages and playback |

Remaining work includes multi-source discovery, a local dataset manager, an extensible fingerprint library, richer source controls, portable full snapshot export/import, and common graph identities across the globe and 3D views. See the [integration audit](FINAL_INTEGRATION_AUDIT.md) and [roadmap](../ROADMAP.md).

The checkpoint passed 14 Rust tests plus the standalone TLS rejection fixture, five frontend projection and navigation tests, JSON Schema validation, formatting, Clippy, and the production frontend and optimized Tauri build. The isolated Windows smoke verified persisted evidence after restart, 2D node selection, the referenced JSON snapshot, IDN cancellation and NXDOMAIN. CT timed out in one live run and responded in a later run. Deterministic fixtures cover CT normalization. The GNU resource merge and frontend chunk-size warnings remain.

Release publication was halted. This source checkpoint was built and tested locally. It is separate from the installers previously attached to the alpha release.

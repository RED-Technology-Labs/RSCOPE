# Internet intelligence coverage

The Domains workspace uses SQLite events and the referenced investigation snapshot. Existing DNS, RDAP, CT, approximate GeoIP, hosting, routing, TLS and fingerprint collection retain their evidence and provenance.

| Capability | Status | Evidence and remaining work |
| --- | --- | --- |
| Mail | PARTIAL | DNS resolver outcomes and observed policy TXT records now enter the canonical snapshot. MX relationships retain support. DKIM selectors and mail transport measurement are pending. |
| Public web exposure | PARTIAL | The snapshot derives service entities only from recorded HTTP responses. The Domains panel inspects the observed origin, protocol, port and supporting response. Historical HTTP snapshots can derive the same service. Other public service inventories and history require separate sources. |
| Vulnerability intelligence | MISSING | A defensive advisory inventory needs package identity and version normalization, source licensing and provenance, uncertainty handling and fixtures. A product header alone is insufficient to establish vulnerability applicability. |
| Host inventory and telemetry | MISSING | Public DNS and HTTP do not establish internal operating system, process or resource telemetry. See the [master audit](RSCOPE_MASTER_COMPLETION_AUDIT.md). |

The focused mail/exposure fixture verifies dual-write parity, policy and web relationships, and preservation of resolver failure. Coverage of these evidence types does not imply a port census or a complete attack-surface inventory.

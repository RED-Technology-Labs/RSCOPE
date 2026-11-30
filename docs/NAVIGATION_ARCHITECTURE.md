# Product navigation

The product sidebar is defined in [product-navigation.ts](../ui/app/product-navigation.ts). Each definition has a stable ID, label, Lucide icon, group and destination. The availability discriminant is either `implemented` or `coming-soon`.

| Group | Product destinations in display order | Availability |
| --- | --- | --- |
| Discovery | Domains | Existing Investigation route with contextual Internet Intelligence tools |
| Infrastructure | Infrastructure, Network, Security | Coming soon |
| Observability | Monitoring, Performance, Topology, Alerts | Coming soon |
| Engineering & System | Architecture Lab, Simulation Lab, Learning Lab, History, Extensions, Settings | History and Settings implemented. Architecture Lab, Simulation Lab, Learning Lab and Extensions coming soon. |

Product previews display the module purpose, planned capabilities and a neutral COMING SOON badge. Their `planned:` identifiers are informational destinations. Selecting one opens a keyboard-dismissible dialog and leaves the underlying workspace and tabs in place. Only registered workspaces enter the command palette and workspace state. Collapsed entries retain accessible names and tooltips.

## Domains

| Contextual view | Evidence or action |
| --- | --- |
| Overview | New and saved investigation actions, lifecycle and stage progress, timestamps, DNS addresses and relationships |
| DNS Records | Recorded resolver results, record values, TTLs, response outcomes and errors |
| IP & ASN | Observed addresses, source observations and available hosting, ASN and approximate GeoIP evidence |
| HTTP / HTTPS | Observed exchanges and redirects, headers, measured timings and request errors |
| TLS Certificates | Verified leaf certificate evidence, issuer, dates and source. Request errors are in HTTP / HTTPS. |
| Technology | Observed response headers and indicative technology and CDN/proxy evidence |
| Subdomains | Bounded Certificate Transparency evidence or the actual source error |
| Mail | Recorded mail-related DNS evidence |
| Evidence | Ordered recorded events with timestamps, source fields, statuses and raw payload in the Inspector |
| Globe, Investigation topology, 3D Timeline and JSON | Contextual tools that open the relevant run in workspace tabs |
| Saved investigations | Opens the same History view exposed by the primary sidebar |

The component registry in App resolves actual workspace views. Legacy route identifiers such as `Investigation`, `Infrastructure`, `Globe`, `3D Timeline` and `JSON` remain valid for existing saved tabs. The contextual Infrastructure route displays as Investigation topology. The Domains item remains active while one of its tools is open. Domains also exposes recorded sources, local GeoIP dataset controls and investigation history.

To promote a future module, implement its workspace and register its route before changing its availability. Give it primary navigation only if it is a distinct product workspace. Keep collectors, resource views and visualizations in the owning module. Add a unique primary icon and extend the navigation tests.

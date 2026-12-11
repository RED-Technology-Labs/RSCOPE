<p align="center"><img src="assets/icons/rscope-metal.png" width="112" alt="R-SCOPE logo"></p>

# R-SCOPE

**Explore, understand, and investigate digital infrastructure.**

![Release v0.1.7-alpha](https://img.shields.io/badge/release-v0.1.7--alpha-42474b)
![Windows x64](https://img.shields.io/badge/Windows-x64-42474b)
![Linux x64 and ARM64](https://img.shields.io/badge/Linux-x64%20%7C%20ARM64-42474b)
![macOS Intel and Apple Silicon](https://img.shields.io/badge/macOS-Intel%20%7C%20Apple%20Silicon-42474b)
[![MIT license](https://img.shields.io/badge/license-MIT-42474b)](LICENSE)

R-SCOPE is a local-first desktop application for evidence-based domain investigation. Enter a public hostname once and explore the DNS, registration, hosting, HTTP, TLS and mail observations in one workspace. Saved investigations stay in a local SQLite database. Live investigations use network sources, and some requests go directly to the target.

This is the first public alpha, intended for evaluation. The application and data interfaces are under active development. Treat results as research evidence with source, time and coverage limitations.

[![R-SCOPE 3D topology with DNS resolvers, IPv4 and IPv6 relationships, TLS certificate evidence, and the collector event log](docs/screenshots/release-overview.png)](docs/screenshots/release-overview.png)

| Explore | Inspect | Revisit |
| --- | --- | --- |
| [Geographic globe](docs/screenshots/globe.png) | [DNS inspector](docs/screenshots/inspector.png) | [Investigation history](docs/screenshots/history.png) |
| [Logical topology](docs/screenshots/topology.png) | [JSON Explorer](docs/screenshots/json-explorer.png) | [Investigation timeline](docs/screenshots/timeline.png) |
| [Initial workspace](docs/screenshots/overview.png) | [Completed investigation](docs/screenshots/investigation.png) | |

## Current features

- Investigate public hostnames using recursive DNS, RDAP registration, public-IP and routing enrichment, bounded HTTP and HTTPS metadata, and mail-related DNS records.
- Inspect DNS answers and TTLs, HTTP headers and redirects, a verified HTTPS peer leaf certificate when available, and indicative technologies from observed resources and headers.
- See approximate public-IP locations on the globe and evidence-backed relationships in logical topology. Explore recorded stage timing with the 2D or 3D timeline and replay.
- Open saved runs, compare observations for the same hostname, and inspect, copy or export the recorded event data in the JSON Explorer.
- The Rust core persists normalized DNS and Web entities, observations and relationships alongside the event history. TLS and technology signals use the same evidence model. A versioned, referenced snapshot is available over desktop IPC.

Source failures are recorded independently. GeoIP is approximate, topology is logical, and CT and registry coverage depend on availability. TLS covers the observed peer leaf. JSON Explorer exports recorded event data. A portable unified snapshot with embedded evidence and verified import is planned. Live collection requires connectivity but no R-SCOPE account or API key.

## Getting started

See [v0.1.7-alpha](https://github.com/RED-Technology-Labs/RSCOPE/releases/tag/v0.1.7-alpha) for currently published downloads. No checksum file is published with this release; the command below prints the installer hash if you want to record it. The build instructions below let you try changes from the repository.

| Platform | Package and installation |
| --- | --- |
| Windows x64 | Run the setup executable and launch **R-SCOPE** from the Start menu. Tested on Windows 11 x64. |
| Linux x64 or ARM64 | Use DEB for Debian-based distributions or RPM for RPM-based distributions. The source build can also produce an AppImage on a compatible glibc desktop. Native packages require compatible GTK 3 and WebKitGTK 4.1. |
| macOS Intel or Apple Silicon | Open the matching DMG and copy **R-SCOPE** to Applications. The alpha disk images are provided without Apple notarization. |

```powershell
Get-FileHash .\R-SCOPE_0.1.7_x64-setup.exe -Algorithm SHA256
```

The Windows installer is unsigned and may show a reputation warning. Setup uses Microsoft Edge WebView2 and may need internet access to install that runtime.

### Build from source

Use a supported Node.js release (22.18 or newer), npm, Git, Rust, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your operating system. Linux builds need the GTK and WebKitGTK development libraries. macOS builds need the Xcode command-line tools.

```powershell
git clone https://github.com/RED-Technology-Labs/RSCOPE.git
cd RSCOPE
npm ci
npm run tauri -- dev
```

`npm run tauri -- build` builds the optimized native desktop application and its platform packages. The packages are under `target/release/bundle/` for the default native target.

Enter `example.com` in the **Domains** toolbar. Inspect DNS, registration, subdomain, IP, routing, hosting, HTTP, TLS, CDN, mail, and technology evidence. **Relationships & Graph** opens the topology, globe, timeline and JSON Explorer. **Sources & Datasets** shows recorded collection outcomes and accepts a local GeoIP dataset with its publisher SHA-256. **Investigation History** reopens saved runs. [Dataset format](docs/audits/BATCH_2_COMPLETION_REPORT.md)

## Project goals and architecture

R-SCOPE brings evidence from domains, addresses, services and infrastructure into a single local workspace. The project prioritizes provenance, visual exploration, interoperability with public data and open-source tooling, and clear boundaries for authorized network measurement. The same evidence can help researchers and learners understand how infrastructure fits together.

Tauri 2 connects a Rust collector and SQLite storage to a React and TypeScript desktop UI built with Vite. Three.js and React Three Fiber render the globe, topology and 3D timeline. The domain engine, storage engine and desktop adapters live in separate modules. [Architecture](docs/ARCHITECTURE.md) · [Data model](docs/DATA_MODEL.md)

## Internet intelligence milestone (partial)

The current milestone connects existing DNS, RDAP, Certificate Transparency, approximate GeoIP, hosting, routing, TLS and fingerprint observations to the unified evidence model. Mail policy DNS evidence and relationships, plus a Network Exposure view derived from recorded HTTP/HTTPS responses, are partially implemented. These views cover the observed origin only and are not a port census or a complete attack-surface inventory.

- **Mail: partial** · DNS resolver outcomes and observed policy TXT records enter the snapshot; DKIM selector discovery and mail transport measurement are not implemented.
- **Public web exposure: partial** · Service records are derived from HTTP/HTTPS responses already observed for the hostname; other public service inventories and history need separate sources.
- **Vulnerability intelligence: not built** · Advisory correlation with package identity, versions, provenance and uncertainty handling remains future work.
- **Host inventory and telemetry: not built** · Internal host, process and resource data require separately scoped authorized collection and are not established by public DNS/HTTP.

This milestone does not mean Internet intelligence is complete. See the [coverage audit](docs/audits/INTERNET_INTELLIGENCE_FINAL_AUDIT.md), [execution status](docs/RSCOPE_EXECUTION_STATUS.md) and [roadmap](docs/ROADMAP.md) for limits and remaining work.

## Coming Soon

- **Defensive security intelligence** · Advisory correlation, including CISA KEV, with explicit scope and evidence for authorized workflows.
- **Infrastructure and observability** · Authorized host, container and service inventory, and later metrics, logs and alerts.
- **Visualization and interoperability** · Shared graph projections, improved timelines and portable investigation import and export.

These are planned areas. [Roadmap](docs/ROADMAP.md)

## Responsible use and contributing

Public-source lookups and direct HTTP or TLS measurements are separate kinds of activity. Use R-SCOPE within your authorization and respect provider policies. A discovered address, subdomain or CDN relationship does not grant authorization to test it.

Feedback, bug reports and contributions are welcome. Read the [contributor guide](CONTRIBUTING.md) and [security reporting policy](SECURITY.md). R-SCOPE is distributed under the [MIT License](LICENSE).

<p align="center"><img src="assets/icons/rscope-metal.png" width="112" alt="R-SCOPE logo"></p>

# R-SCOPE

**Explore, understand, and investigate digital infrastructure.**

![Release v0.1.6-alpha](https://img.shields.io/badge/release-v0.1.6--alpha-42474b)
![Windows x64](https://img.shields.io/badge/Windows-x64-42474b)
[![MIT license](https://img.shields.io/badge/license-MIT-42474b)](LICENSE)

R-SCOPE is a local-first Windows desktop application for evidence-based domain investigation. Enter a public hostname once and explore the DNS, registration, hosting, HTTP, TLS and mail observations in one workspace. Saved investigations stay in a local SQLite database. Live investigations use network sources, and some requests go directly to the target.

This is the first public alpha, intended for evaluation. The application and data interfaces are under active development. Treat results as research evidence with source, time and coverage limitations.

## Screenshots

The screenshots show the Windows application and recorded evidence from a public `example.com` investigation.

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

Download the Windows x64 setup executable and `SHA256SUMS.txt` from [v0.1.6-alpha](https://github.com/RED-Technology-Labs/RSCOPE/releases/tag/v0.1.6-alpha). Check the file hash against the published checksum, run setup, then launch **R-SCOPE** from the Start menu. The installer was verified on Windows 11 x64.

```powershell
Get-FileHash .\R-SCOPE_0.1.6_x64-setup.exe -Algorithm SHA256
```

This alpha installer is unsigned. Windows may show a reputation warning. Setup uses Microsoft Edge WebView2 and may need internet access to install that runtime.

### Build from source

On Windows x64, use a supported Node.js release (22.18 or newer), npm, Git, and the Rust and C++ toolchain described in the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows). Install WebView2 if needed.

```powershell
git clone https://github.com/RED-Technology-Labs/RSCOPE.git
cd RSCOPE
npm ci
npm run tauri -- dev
```

`npm run tauri -- build` builds the optimized desktop application and NSIS setup executable. The installer is under `target/release/bundle/nsis/` for the default native target.

Enter `example.com` in the toolbar to start. Open a completed stage to inspect its evidence, or open History to revisit a saved run.

## Project goals and architecture

R-SCOPE brings evidence from domains, addresses, services and infrastructure into a single local workspace. The project prioritizes provenance, visual exploration, interoperability with public data and open-source tooling, and clear boundaries for authorized network measurement. The same evidence can help researchers and learners understand how infrastructure fits together.

Tauri 2 connects a Rust collector and SQLite storage to a React and TypeScript desktop UI built with Vite. Three.js and React Three Fiber render the globe, topology and 3D timeline. The domain engine, storage engine and desktop adapters live in separate modules. [Architecture](docs/ARCHITECTURE.md) · [Data model](docs/DATA_MODEL.md)

## Coming Soon

- **Internet intelligence** · Broader subdomain, CT, IP and routing context, plus expanded local technology fingerprinting.
- **Defensive security intelligence** · Advisory correlation, including CISA KEV, with explicit scope and evidence for authorized workflows.
- **Infrastructure and observability** · Authorized host, container and service inventory, and later metrics, logs and alerts.
- **Visualization and interoperability** · Shared graph projections, improved timelines and portable investigation import and export.

These are planned areas. [Roadmap](docs/ROADMAP.md)

## Responsible use and contributing

Public-source lookups and direct HTTP or TLS measurements are separate kinds of activity. Use R-SCOPE within your authorization and respect provider policies. A discovered address, subdomain or CDN relationship does not grant authorization to test it.

Feedback, bug reports and contributions are welcome. Read the [contributor guide](CONTRIBUTING.md) and [security reporting policy](SECURITY.md). R-SCOPE is distributed under the [MIT License](LICENSE).

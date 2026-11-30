# RSCOPE

RSCOPE is a local-first Windows desktop workspace for public domain investigation. The interactive globe, history and workspace shell run locally. Collectors need internet access to retrieve fresh observations.

## Screenshots

![Metallic globe and investigation workspace](docs/design/screenshots/globe.png)

![Isometric topology from an example.com investigation](docs/design/screenshots/infrastructure.png)

![3D Timeline from the same public investigation](docs/design/screenshots/timeline.png)

The approved interface and globe and the two baseline screenshots were reviewed from the supplied chat attachment. The separately named reference PNGs are absent from the repository. Set `RSCOPE_SCREENSHOT_DIR` to an existing folder before running the Windows smoke test to capture the current globe, logical infrastructure and 3D timeline.

## Workspace features

- Use Ctrl+K for domain queries, local IP and ASN evidence, saved runs and workspace commands.
- Open the tab context menu with right-click or Shift+F10. Use arrow keys, Home and End to switch tabs.
- The domain header lists distinct IPv4 and IPv6 observations, measured response-header timing and indicative proxy or CDN headers. Select an address to inspect its supporting evidence.
- Open Infrastructure, 3D Timeline or View JSON from a live or saved domain run. The timeline defaults to 2D and offers a 3D toggle, replay, speed, scrubbing and stage evidence. The isometric view shows logical evidence and supports selection, pan, zoom and focus. The JSON explorer supports tree search, raw and formatted views, clipboard and JSON export.
- Zoom the globe for country borders and labels, then city labels. Geographic data ships with the app.

## Run on Windows

Install Node.js 22.18 or newer, Rust for MSVC, Visual Studio Build Tools with Desktop development with C++, and Microsoft Edge WebView2 Runtime. Run these commands from this folder.

```powershell
npm ci
npm run tauri -- dev
```

To build and start a standalone desktop executable with the frontend embedded:

```powershell
npm run tauri -- build --debug --no-bundle
Start-Process .\target\debug\rscope.exe
```

For an optimized executable, omit `--debug` and use `target\release\rscope.exe`. Windows is the supported test platform. The app uses Tauri cross-platform APIs, but Linux packaging and execution need separate verification.

## Investigate a domain

Enter a hostname such as `example.com` in the toolbar. Open any completed stage or event to inspect its evidence. Relationships exposes DNS answers, address observations and Certificate Transparency entries. Select a globe marker to inspect the GeoIP observation. Drag to orbit, scroll to zoom and right-drag to pan. In History, open a saved run or select a baseline to compare two completed runs for the same domain. Use Timeline to replay stored events. Settings controls the startup public-IP lookup.

## Architecture

- React, TypeScript, Vite, Tailwind CSS and Zustand implement the desktop shell. The module registry in `ui/layout/App.tsx` connects navigation to workspace, inspector and activity components. Future modules are marked Planned.
- Three.js, React Three Fiber and Drei render the globe, camera controls and geographic relationships. Land geometry comes from the bundled Natural Earth world-atlas dataset. GeoIP markers identify approximate public-IP locations. Arcs illustrate relationships and carry no network-path measurement.
- Tauri 2 exposes typed command boundaries to the Rust core. Collectors run concurrently with request limits, timeouts and cancellation. Each committed event is emitted to the frontend with a run ID, sequence and UTC timestamp.
- SQLite stores the event stream, run summaries and preferences in the Tauri app-local data directory under `com.rscope.desktop`. Schema versioning uses SQLite `user_version`. Event streams serve as investigation snapshots. No accounts, API keys or remote database are required.

## Current sources and coverage

| Stage | Evidence |
| --- | --- |
| DNS | Google Public DNS and Cloudflare recursive views for A, AAAA, CNAME, MX, NS, TXT, SOA and CAA, including answers, TTL, status and timing |
| Registration | IANA RDAP bootstrap and registry response, including public status, dates, nameservers and registrar data when returned |
| Hosting | Up to six public IPs, Google PTR, ipwho.is approximate geography and organization, and RIPEstat route prefix and origin ASN |
| Web | HTTP and HTTPS, bounded same-host redirects, timings and headers, redacted cookie values, sampled response bytes, robots.txt, referenced HTML resources and evidence-backed technology indicators |
| Certificates | HTTPS peer leaf certificate and passive crt.sh subdomain names with logged certificate references and up to eight DNS resolution attempts |
| Mail | MX, TXT, DMARC, MTA-STS and TLS-RPT DNS observations |

Each collector can report unavailable evidence independently. Cross-host redirects are recorded and stop collection. Direct web requests use validated public DNS addresses. Changes compare DNS and mail answers, IPs, CT names and available web technology and certificate evidence. There is no scheduled monitoring.

Current gaps include WHOIS fallback, third-party history, reputation feeds, active port and service discovery, SMTP negotiation, DKIM selector workflows, a web crawler, vulnerability-feed correlation, and full TLS chain and cipher enumeration. The relationship view is derived from stored evidence. It has no separate graph database or normalized entity tables.

## Tests

```powershell
npm run build
node --test scripts/evidence.test.mjs scripts/timeline.test.mjs
cargo test --workspace
npm run tauri -- build --debug --no-bundle
node scripts/desktop-smoke.mjs
```

The Windows smoke test starts the built desktop executable, checks toolbar hints, sidebar motion, scrollbar idle, search, tabs, globe and zoom levels, submits a real public investigation, checks JSON, topology and 3D timeline, cancels a second run, and restarts to verify stored evidence and replay. It uses a temporary local database, WebView profile and localhost debugging port, leaving the normal app profile intact. DNS, RDAP and HTTPS assertions require reachable public sources.


## Project documentation

[Architecture](docs/ARCHITECTURE.md) ? [Folders](docs/FOLDER_STRUCTURE.md) ? [Design system](docs/DESIGN_SYSTEM.md) ? [UI and UX](docs/UI_UX_GUIDELINES.md) ? [3D engine](docs/3D_ENGINE.md) ? [Domain investigation](docs/DOMAIN_INVESTIGATION.md) ? [Data model](docs/DATA_MODEL.md) ? [Coding standards](docs/CODING_STANDARDS.md) ? [Git workflow](docs/GIT_WORKFLOW.md) ? [Roadmap](docs/ROADMAP.md) ? [Decisions](docs/decisions) ? [Agent instructions](AGENTS.md)

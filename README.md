# RSCOPE

RSCOPE is a local-first Windows desktop workspace for public domain investigation. The interactive globe, history and workspace shell run locally. Collectors need internet access to retrieve fresh observations.

## Run on Windows

Install Node.js 22.12 or newer, Rust for MSVC, Visual Studio Build Tools with Desktop development with C++, and Microsoft Edge WebView2 Runtime. Run these commands from this folder.

```powershell
npm ci
npm run tauri -- dev
```

To build and start a standalone desktop executable with the frontend embedded:

```powershell
npm run tauri -- build --debug --no-bundle
Start-Process .\src-tauri\target\debug\rscope.exe
```

For an optimized executable, omit `--debug` and use `src-tauri\target\release\rscope.exe`. Windows is the supported test platform. The app uses Tauri cross-platform APIs, but Linux packaging and execution need separate verification.

## Investigate a domain

Enter a hostname such as `example.com` in the toolbar. Open any completed stage or event to inspect its evidence. Relationships exposes DNS answers, address observations and Certificate Transparency entries. Select a globe marker to inspect the GeoIP observation. Drag to orbit, scroll to zoom and right-drag to pan. In History, open a saved run or select a baseline to compare two completed runs for the same domain. Use Timeline to replay stored events. Settings controls the startup public-IP lookup.

## Architecture

- React, TypeScript, Vite, Tailwind CSS and Zustand implement the desktop shell. The module registry in `src/App.tsx` connects navigation to workspace, inspector and activity components. Future modules are marked Planned.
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
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri -- build --debug --no-bundle
node scripts/desktop-smoke.mjs
```

The Windows smoke test starts the built desktop executable, checks the shell and WebGL canvas, submits a real public investigation, checks cancellation, and restarts the app to verify stored evidence and replay. Close other RSCOPE windows before running it. It uses a temporary localhost WebView2 debugging port and leaves the public test runs in local history. DNS, RDAP and HTTPS assertions require reachable public sources.

# Batch 2 validation

Rust fixtures exercise CT/DNS/TLS merging, IDN and hostname boundaries, filtering wildcard certificate names, canonical IPv6 addresses, dual-write parity and SQLite restart. Dataset fixtures cover SHA rejection, longest-prefix IPv4 and IPv6 and expiry. Windows smoke exercises dataset install, rejected replacement, restart, centered collapsed rail with overflow and shared selection from 3D to 2D.

External passive DNS, live wildcard detection, and automated dataset downloads are outside the implemented coverage. These scenarios have no end-to-end pass result.

The Windows production build and smoke test passed. The live run completed DNS, CT, Registration, Web and Hosting while Mail was unavailable. Shared address selection recovered through the second configured resolver when the first returned no usable addresses. The suite passed 17 Rust tests, one separately run TLS rejection test, six frontend tests, Clippy and JSON Schema validation.

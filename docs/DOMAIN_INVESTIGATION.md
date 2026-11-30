# Domain investigation

Submit a public hostname. Rust validates it and runs DNS, Registration, Hosting, Web, Certificates and Mail collectors concurrently. Google and Cloudflare provide recursive DNS answers. IANA and registries provide RDAP. Hosting uses PTR, RIPEstat and ipwho.is. Web uses bounded same-host requests pinned to public addresses. crt.sh supplies passive CT evidence when reachable. Mail uses DNS observations.

Events reach the inspector and live timeline after SQLite writes. History opens saved runs, compares snapshots and replays evidence. The collectors expose source failures independently. WHOIS fallback, active service discovery and full TLS enumeration remain outside current coverage.

DNS observations distinguish answers, no records, NXDOMAIN, resolver errors and request failures. Hosting and Web share one public-address lookup. Collectors have a 45-second deadline. Cancellation records terminal states for unfinished stages. A failed optional body or redirect request preserves response evidence already observed.

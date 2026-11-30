# Internet intelligence implementation

CT normalizes IDNs, rejects unrelated hosts, deduplicates certificate IDs, and preserves up to 250 names and 12 certificate references per name. Certificate wildcard patterns are counted as certificate evidence. CT discovery makes no follow-up DNS queries. Existing stored measured DNS remains available.

Hosting caches the authoritative IANA address bootstrap once per family per run. It selects the most specific supported HTTPS RIR service for a previously observed public IP. An unavailable allocation, GeoIP, reverse DNS or routing source does not replace its siblings. Registration, CT names, hosting and routing are projected into SQLite's existing sidecar. RDAP registration has a contextual investigation tab.

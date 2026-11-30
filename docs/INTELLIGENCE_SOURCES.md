# Intelligence sources

Key-free collection still depends on network reachability for live data. Cache and import carry source timestamps and age.

IP allocation uses IANA IPv4 and IPv6 bootstrap registries and approved HTTPS RIR services. The bootstrap is shared among addresses of its family in a single run. CT uses one passive index and retains recorded certificate references.

Local GeoIP accepts operator-supplied prefix datasets under their stated license. Import validates the publisher checksum. Verified TLS SANs and DNS answers already collected for the submitted target contribute to hostname evidence alongside CT.

| Source | Class and credentials | Coverage and limitations |
| --- | --- | --- |
| OS resolver, Google and Cloudflare | Native client and public DNS. No API key for normal queries. | Current collector uses DoH providers. A system resolver adapter is proposed. Answers are resolver-specific and cacheable. [DoH standard](https://www.rfc-editor.org/rfc/rfc8484.html) |
| IANA bootstrap and RDAP registries | Downloadable registry routing and public HTTPS. No key for public records. | Current registration collector. Data can be redacted, unavailable or rate limited. Cache bootstrap mapping separately. [RDAP bootstrap](https://www.rfc-editor.org/rfc/rfc9224.html) |
| crt.sh and CT | Public index and public log ecosystem. Current lookup uses no key. | CT describes issuance history and candidate names. It does not establish live deployment or comprehensive inventory. [CT standard](https://www.rfc-editor.org/rfc/rfc9162.html) |
| RIPEstat, PTR and ipwho.is | Public lookup. Existing adapters send requests without credentials. | Observed routing origin, reverse names and approximate GeoIP. Record dataset age, coverage and source-specific usage terms. [RIPEstat API](https://stat.ripe.net/docs/data-api/ripestat-data-api) |
| HTTP, TLS and mail policy | Native measurement and DNS analysis. No service keys for public targets. | Existing sample yields web metadata, verified peer leaf and published mail policy. Measures configured scope only. |
| curl and OpenSSL | Local open-source tools. No provider key. | Future diagnostic adapters for permitted targets. Review binary provenance, versions and licenses before enabling. |
| Natural Earth and GeoLite | Downloadable geographic context. Natural Earth is already used. GeoLite is an optional separately licensed import. | Map geometry is separate from IP locations. Match license and version before distributing any database. [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/) [MaxMind licensing](https://www.maxmind.com/en/site-license-overview) |
| Shodan and Censys | Optional vendor APIs. Credentials and entitlement needed for API access. | Historical host observations are provider-specific. Keep source and observation dates, and check redistribution rights. [Shodan API](https://developer.shodan.io/api) [Censys API](https://docs.censys.com/reference/get-started) |
| Wappalyzer | Optional commercial API. | Independent enrichment. Local fingerprinting uses authored or appropriately licensed signals. [Wappalyzer lookup](https://www.wappalyzer.com/docs/api/v2/lookup/) |
| RIPE RIS and RIR data | Public MRT downloads and RIR registry lookups, without a vendor key. | Cache selected routing snapshots by release. RIS documents 8-hour dumps and 5-minute updates. A routing vantage point is distinct from ownership. Check reuse terms per dataset. [RIS archives](https://ris.ripe.net/docs/mrt/) |
| NVD | Public JSON downloads, with no API key for feed files. | Cache daily year files and recent/modified feeds updated approximately every two hours. Keep feed digest and notice. CVE coverage and CPE matching are imperfect. [NVD feeds](https://nvd.nist.gov/vuln/data-feeds) |
| CISA KEV | Public downloadable catalog. | Cache by catalog revision and refresh when published. KEV membership informs remediation priority and does not establish that a given deployment is vulnerable. [CISA KEV catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) |
| Fingerprint definitions | Local authored or explicitly licensed JSON rule packs. No key. | Version and cache rule sets with reproducible updates. A public repository alone does not grant redistribution rights. |

Dataset registry entries should retain origin, release date, license and attribution, content digest, refresh policy and active version. Stage refreshes, validate integrity/schema, activate atomically and keep one rollback version. Keep licensed datasets separate from code releases until redistribution rights are verified. Offline runs disclose datasets that are missing or stale.

Honor documented quotas and retry hints. Use DNS TTLs, HTTP cache validators and release metadata where available. Otherwise use a conservative source-specific expiry. Keep byte quotas and evict inactive versions before deleting the active or rollback version. Treat failed refreshes as stale availability and record the last successful dataset version.

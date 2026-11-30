# Scope and security

CT-generated names are treated as historical evidence. Their appearance never schedules additional network measurement. IP RDAP operates on public addresses already observed for the submitted target.

| Mode | Boundary |
| --- | --- |
| Passive | Public registries, recursive DNS, historical observations and offline datasets. Disclose the query targets sent to third parties. |
| Bounded measurement | Explicit user choice for ordinary HTTP and TLS metadata on the submitted target. Record probe outcome and policy decisions. Treat redirects and discovered entities as observations unless independently within policy. |
| Authorized assessment | Separate owner-approved workflow with purpose, scope, expiration, audit and revocation. Keep disabled in Phase 0. Public visibility and provider records do not imply authorization. |

For future authorized defensive measurements, enforce policy in the backend at admission and before network access. Deny missing or expired approvals and private, loopback, link-local, special-use or ambiguous destinations in the public profile. Keep third-party shared infrastructure out of scope absent independent authorization. Import, replay and visualization never perform network work. Test scope denial using offline policy fixtures.

Policy records describe named roots, explicit host/address or CIDR inclusions, exclusions, permitted operation classes, deadlines, concurrency and request limits. Denials take precedence. Keep scope changes immutable per run, apply revocation through cancellation, and persist decisions using opaque authorization references.

Use OS-backed credential storage if optional integrations are added. Keep tokens, authentication headers, cookies, userinfo, raw private identifiers and local configuration out of events, diagnostics and exports. Sanitize evidence before export and preserve withheld reasons. Bound imported JSON size, depth and decoded bytes. Treat provider responses as untrusted text. Validate dataset updates before activation and audit policy decisions without logging secrets. Define retention, deletion and backup ownership before storing unattended telemetry.

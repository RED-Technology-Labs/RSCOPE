# Batch 2 delivery

Recorded root DNS, verified HTTPS leaf SANs and CT entries now converge on one hostname identity within a saved investigation. Existing stored fragments using a `subdomain:` identity are normalized on read. New subdomain candidates are not automatically queried.

In Settings, select an independently obtained UTF-8 GeoIP dataset JSON and enter the publisher's SHA-256. The document contains `provider`, `version`, `license`, `expires_at` (RFC 3339) and `records`. Each record has a canonical CIDR `prefix`, `latitude`, `longitude` and optional `country`, `region`, and `accuracy_km`. The 4 MiB limit and unique-prefix check apply before storage. Installed data uses the matching most-specific prefix for IPv4/IPv6 and remains approximate. Expired or corrupt local data can be replaced, and addresses without a local match use the existing online lookup.

2D and 3D render the saved snapshot when available. Selecting a node retains its investigation and entity IDs. Globe selects matching IP IDs when coordinates are available. Timeline attaches canonical IDs to observations already visible at the current playback stage.

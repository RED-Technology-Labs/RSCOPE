# Phase 0 design validation

These scenarios are design checks. The proposed scheduler, importer and storage projections require implementation before runtime verification.

| Scenario | Expected result |
| --- | --- |
| Multiple A and AAAA records | Distinct canonical address nodes retain every resolver observation and TTL. |
| Multiple subdomains | Candidate entities retain the discovery source and verification state. Discovery never grants execution scope. |
| Several technologies | Independent rules attach supporting and conflicting signals to each inferred technology. |
| CDN | Edge indicators carry provenance and confidence without assigning a hidden origin. |
| Multiple certificates | Fingerprints distinguish certificates, and history from CT remains separate from a measured peer leaf. |
| Public host observations | Imported records attach to the canonical IP with their original source and time. |
| Incomplete public data | Coverage and unavailable sections remain explicit, including when no source returned evidence. |
| Source unavailable | Record a source-local error and keep successful sibling results. |
| Conflicting history | Return distinct observations, with each view able to display dates and source versions. |
| Parallel collectors | Dependencies release on committed evidence. Sequence is assigned by the commit path. |
| Cancellation | Persist terminal outcomes and freeze the committed partial graph. |
| Export and import | Complete exports embed allowed bytes. Import verifies structure, digests and references before an atomic write. |
| Thousands of entities | Page storage reads and stream export. Bound graph expansion and keep the total count visible. |
| Replay | Reconstruct the timeline by stored sequence. No dispatch occurs. |
| Restricted active discovery | Use an offline fixture for unapproved, expired and out-of-scope cases. Verify denial and absence of network dispatch. |

The schema validation script checks full and referenced document shapes, several invalid cases and a 5,000-entity document. Referential integrity, successful import, scope enforcement and performance limits remain Phase 1 runtime acceptance tests.

Install the standalone validator with `python -m pip install "jsonschema[format]"`, then run `python scripts/validate-investigation-schema.py`. The desktop application has no Python dependency.

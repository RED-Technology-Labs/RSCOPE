# Data model

## Canonical contract

The [version 1.0 schema](../schemas/investigation.schema.json) defines the interchange contract. Batch 1 implements its referenced snapshot mode for existing DNS and Web collectors, including peer TLS and resource-based technology indicators. The original event format remains readable.

The expansion projects CT names as historical observations, RDAP domain and address allocations as registry evidence, and approximate GeoIP as estimated. RIPEstat contributes observed prefix and origin relationships. The JSON Explorer can open the existing referenced snapshot format.

Hostname identity uses `domain:<normalized name>` across roots and subdomains. A subdomain's role is represented by its kind within the current run. Saved legacy `subdomain:` IDs and attached edges are normalized when constructing a snapshot.

Mail resolver queries retain accepted policy owners and status. A policy relationship requires an observed TXT answer. Web service keys use the recorded HTTP origin and port, and a service relationship references the response observation. Snapshot construction derives this relationship for both current and historical recorded responses.

| Record | Identity and semantics |
| --- | --- |
| Entity | Opaque ID and unique kind/key pair. Host keys use normalized A-labels, IP keys use canonical binary address identity, certificate keys use DER fingerprints, and service keys include address, transport and port. Keep labels and timestamps out of identity. |
| Relationship | Typed directed edge between entity IDs, backed by at least one observation. Preserve confidence and distinguish present, historical and inferred evidence in the projection. |
| Observation | One fact about an entity from a source and collector. Retain normalized value, optional safe raw value, collection time, original time when known, expiry, confidence, verification and evidence references. |
| Evidence | Byte digest, source, capture time, media type and disposition. Embed exportable bytes as base64 or withhold with a reason. Reference local content-addressed blobs only in modes that allow it. |
| Source | Stable provider identity, version and category, attribution, availability and optional license or dataset revision. Credentials stay out of the record. |
| Event | Run-local sequence, event kind, time and optional collector/attempt/status. Sequence orders replay. Timestamps describe observed chronology. |

Classification uses observed, measured, inferred, estimated or simulated. Provenance independently captures historical, local measurement, public registry, local calculation, public lookup or simulation. Missing source time stays unknown. A confidence score is a rule output and does not substitute for verification.

Import must validate schema and format before writing, then verify unique IDs, canonical keys, reference integrity, sequence order, temporal consistency, policy metadata and embedded byte hashes. JSON Schema covers record shape, not cross-record integrity. Imported records are inert. Legacy conversion maps known facts, preserves source envelopes where exportable, records conversion gaps and leaves the original rows intact. Preserve local run IDs with collision-safe import mapping.

## Current persisted run format

Schema revision 2 adds `unified_fragments`, keyed by the existing run ID and event sequence. DNS and Web terminal events write their canonical fragment in the same transaction as the legacy event. Existing records are projected on demand, and fragments are never backfilled. The snapshot API reads a single run in sequence from a consistent database read. Its `exported_at` field uses the last committed event time as a deterministic snapshot watermark.

Evidence references have the form `event:<sequence>#<JSON Pointer>` and resolve against the original event's `data` field within that run. The SHA-256 covers the referenced JSON value serialized by Rust. DNS retains resolver JSON for new results. Web retains each exchange's recorded URL, headers, timings and redirect decision in its original event. Endpoint and certificate entities are separate. New peer leaf records include a SHA-256 DER fingerprint. Older leaves without fingerprints remain endpoint observations. Handshake failure has no certificate entity. The collector exposes HTTP version and leaves negotiated TLS version unknown.

Observations are attached to a run through the snapshot envelope. Entity first and last seen times are derived from supporting observations when available. Duplicate edges accumulate observation IDs without collapsing conflicting resolver records. Confidence `1` represents a direct evidence link. Confidence `0` represents a link without verified or calibrated confidence, such as an indicative technology match. Check classification and verification alongside the score.

Stored runs carry ID, domain, start time and status. Events are ordered by run ID and sequence and carry UTC time, stage, status and collector-specific data.

```json
{"version":1,"id":"run UUID","sequence":3,"stage":"DNS","status":"completed","at":"RFC 3339 UTC","data":{"observations":[]}}
```

Domain, address, certificate and registry entities are projections of evidence. Relationship types include DNS resolution, certificate name observations and approximate GeoIP relationships. Preserve collector source, timing and original fields. Treat proxy indicators as indicative evidence. The SQLite event stream is authoritative and entity projections are reconstructible.

Older events omit the version field and remain readable.


Timeline rows pair recorded start and terminal events. A duration is reported only when the stage has both boundaries. Run-to-collector links indicate membership. A cancellation updates unfinished lanes without a synthetic completion event.

DNS observations can include outcome, response code, truncation, resolver provenance, request timing and queue timing. Cancellation records explicit stage events. The storage transaction admits events only for existing running runs.

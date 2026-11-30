# Data model

Stored runs carry ID, domain, start time and status. Events are ordered by run ID and sequence and carry UTC time, stage, status and collector-specific data.

```json
{"version":1,"id":"run UUID","sequence":3,"stage":"DNS","status":"completed","at":"RFC 3339 UTC","data":{"observations":[]}}
```

Domain, address, certificate and registry entities are projections of evidence. Relationship types include DNS resolution, certificate name observations and approximate GeoIP relationships. Preserve collector source, timing and original fields. Treat proxy indicators as indicative evidence. The SQLite event stream is authoritative and entity projections are reconstructible.

Older events omit the version field and remain readable.


Timeline rows pair recorded start and terminal events. A duration is reported only when the stage has both boundaries. Run-to-collector links indicate membership. A cancellation updates unfinished lanes without a synthetic completion event.

DNS observations can include outcome, response code, truncation, resolver provenance, request timing and queue timing. Cancellation records explicit stage events. The storage transaction admits events only for existing running runs.

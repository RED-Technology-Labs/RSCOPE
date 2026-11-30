# Evidence and observation model

Status: Accepted for the architecture proposal. Implementation is tracked in the roadmap.

Store source-specific observations separately from entities and evidence bytes. Preserve conflicts and time context. This increases record count but prevents history from being overwritten.

Batch 1 keeps recorded values in the existing event data and stores pointers and SHA-256 digests with each typed fragment. The pointer identifies a JSON value within the scoped run.

[Design details](../DATA_MODEL.md)

type Status = 'queued' | 'running' | 'completed' | 'partial' | 'unavailable' | 'failed'
  | 'cancelled' | 'interrupted' | 'skipped'

export interface InvestigationSnapshot {
  schema_version: '1.0'
  export_mode: 'referenced'
  investigation: { id: string; status: Status }
  target: { kind: 'domain'; input: string; normalized: string; entity_id: string }
  scope: { mode: 'bounded_measurement'; policy_version: string }
  summary: { description: string }
  entities: { id: string; kind: string; key: string; attributes: Record<string, unknown> }[]
  observations: {
    id: string
    entity_id: string
    source_id: string
    collector_id: string
    kind: string
    normalized: unknown
    collected_at: string
    classification: 'observed' | 'measured' | 'inferred' | 'estimated' | 'simulated'
    provenance: 'public_lookup' | 'local_measurement' | 'local_calculation' | 'historical'
    confidence: number
    verification: 'verified' | 'unverified' | 'unavailable'
    evidence_ids: string[]
    metadata: Record<string, unknown>
  }[]
  relationships: { id: string; kind: string; from: string; to: string; observation_ids: string[]; confidence: number }[]
  evidence: {
    id: string
    source_id: string
    captured_at: string
    media_type: 'application/json'
    sha256: string
    storage: 'referenced'
    blob_id: string
  }[]
  sources: {
    id: string; name: string; version: string; category: 'native' | 'public'
    availability: 'available'; attribution: string
  }[]
  collector_results: {
    id: string; status: Status; attempts: number; source_ids: string[]; observation_ids: string[]
    started_at?: string; ended_at?: string
  }[]
  events: {
    sequence: number; at: string; kind: string; status: Status
    collector_id?: string; attempt?: number; observation_ids?: string[]
  }[]
  errors: { code: string; message: string; retryable: boolean; at: string; collector_id?: string; source_id?: string }[]
  limitations: string[]
  timestamps: { started_at: string; ended_at?: string; exported_at: string }
}

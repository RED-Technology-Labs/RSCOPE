import { useEffect, useState } from 'react'
import type { InvestigationSnapshot } from '../../../modules/core-types/investigation'
import { storedSnapshot } from '../../services/workspace.service'
import { inspect } from '../../stores/workspace'

export function IntelligenceGraph({ resource, revision }: { resource?: string; revision: number }) {
  const [result, setResult] = useState<{ id: string; revision: number; snapshot?: InvestigationSnapshot; error?: string }>()
  const [term, setTerm] = useState('')
  const [kind, setKind] = useState('')
  const [source, setSource] = useState('')
  useEffect(() => {
    if (!resource) return
    let current = true
    void storedSnapshot(resource).then(snapshot => {
      if (current) setResult({ id: resource, revision, snapshot: snapshot ?? undefined })
    }).catch(error => {
      if (current) setResult({ id: resource, revision, error: String(error) })
    })
    return () => { current = false }
  }, [resource, revision])
  const matches = result?.id === resource && result?.revision === revision
  const snapshot = matches ? result?.snapshot : undefined
  if (!snapshot) return <p className="scene-error">{!resource ? 'Open an investigation to view relationships.' : matches ? result?.error ?? 'Snapshot unavailable.' : 'Loading relationships…'}</p>
  const root = snapshot.entities.find(entity => entity.id === snapshot.target.entity_id)
  const sourceObservations = new Set(snapshot.observations.filter(observation => observation.source_id === source).map(observation => observation.id))
  const relationships = snapshot.relationships.filter(edge => !source || edge.observation_ids.some(id => sourceObservations.has(id)))
  const connected = new Set(relationships.flatMap(edge => [edge.from, edge.to]))
  const kinds = [...new Set(snapshot.entities.map(entity => entity.kind))]
  const search = term.trim().toLowerCase()
  const related = snapshot.entities.filter(entity => entity !== root && connected.has(entity.id)
    && (!kind || entity.kind === kind) && (!search || entity.key.toLowerCase().includes(search)))
  const visible = related.slice(0, 18)
  const layout = new Map(visible.map((entity, index) => {
    const angle = index * 2 * Math.PI / visible.length
    return [entity.id, { entity, x: 50 + 38 * Math.cos(angle), y: 50 + 39 * Math.sin(angle) }]
  }))
  if (root) layout.set(root.id, { entity: root, x: 50, y: 50 })
  return <div className="intelligence-graph">
    <div className="intelligence-filter">
      <input aria-label="Find graph entity" placeholder="Find an entity" value={term} onChange={event => setTerm(event.target.value)}/>
      <select aria-label="Graph entity type" value={kind} onChange={event => setKind(event.target.value)}>
        <option value="">All types</option>{kinds.map(type => <option key={type}>{type}</option>)}
      </select>
      <select aria-label="Graph evidence source" value={source} onChange={event => setSource(event.target.value)}>
        <option value="">All sources</option>{snapshot.sources.map(provider => <option value={provider.id} key={provider.id}>{provider.name}</option>)}
      </select>
    </div>
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">{relationships.map(edge => {
      const from = layout.get(edge.from)
      const to = layout.get(edge.to)
      return from && to && <line key={edge.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} vectorEffect="non-scaling-stroke"/>
    })}</svg>
    {[...layout.values()].map(({ entity, x, y }) => <button type="button" key={entity.id} title={entity.key} style={{ left: x + '%', top: y + '%' }}
      onClick={() => inspect({ title: entity.key, data: {
        ...entity.attributes,
        kind: entity.kind,
        observations: snapshot.observations.filter(observation => observation.entity_id === entity.id),
        relationships: snapshot.relationships.filter(edge => edge.from === entity.id || edge.to === entity.id),
      } })}>{entity.key}</button>)}
    <small>{visible.length} of {related.length} related entities</small>
  </div>
}

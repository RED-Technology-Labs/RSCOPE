import type { Event, Payload } from '../core-types/model'
import { investigationEvidence } from '../domain-investigation/evidence'

import { addressEntityId, domainEntityId } from '../core-types/entity-identity'
import type { InvestigationSnapshot } from '../core-types/investigation'

export type NodeKind = 'domain' | 'address' | 'resolver' | 'web' | 'proxy' | 'client' | 'server' | 'application' | 'database' | 'cache' | 'queue' | 'load-balancer' | 'network' | 'storage' | 'container'
export type InfrastructureNode = { id: string; title: string; kind: NodeKind; evidence: Payload; position: [number, number, number] }
export type InfrastructureEdge = { from: string; to: string; relation: string }

export function infrastructureGraph(events: Event[]) {
  const { domain, addresses, response, indicators } = investigationEvidence(events)
  const nodes: InfrastructureNode[] = []
  const edges: InfrastructureEdge[] = []
  if (!domain) return { nodes, edges }
  const domainId = domainEntityId(domain)
  const webId = 'url:' + (/^https?:\/\/[^/?#]+/i.exec(response?.source ?? '')?.[0] ?? '')
  nodes.push({ id: domainId, title: domain, kind: 'domain', position: [0, 0, 0], evidence: { domain, source: 'Investigation request' } })
  const visible = addresses.slice(0, 18)
  for (const [index, { ip, ...record }] of visible.entries()) {
    const row = Math.floor(index / 6)
    const offset = index % 6 - (Math.min(6, visible.length - row * 6) - 1) / 2
    nodes.push({ id: addressEntityId(ip), title: ip, kind: 'address', position: [offset * 2.1, 0, 3 + row * 2.5], evidence: { ip, ...record } })
    edges.push({ from: domainId, to: addressEntityId(ip), relation: 'Resolves to' })
  }
  const resolvers = [...new Set(addresses.flatMap(a => a.observations.map(o => o.source)))].filter(Boolean).slice(0, 3)
  for (const [index, resolver] of resolvers.entries()) {
    nodes.push({ id: resolver, title: resolver, kind: 'resolver', position: [(index - (resolvers.length - 1) / 2) * 2.25, 0, -2.8],
      evidence: { source: resolver, observations: addresses.flatMap(a => a.observations.filter(o => o.source === resolver).map(o => ({ address: a.ip, ...o }))) } })
    edges.push({ from: resolver, to: domainId, relation: 'Observed DNS answers' })
  }
  if (response) {
    nodes.push({ id: webId, title: 'HTTP endpoint', kind: 'web', position: [4, 0, -.7], evidence: response })
    edges.push({ from: domainId, to: webId, relation: 'Observed response' })
  }
  if (indicators.length) {
    nodes.push({ id: 'proxy', title: 'Proxy / CDN evidence', kind: 'proxy', position: [5, 0, -3.4],
      evidence: { confidence: 'indicative', source: response?.source, headers: Object.fromEntries(indicators) } })
    edges.push({ from: webId, to: 'proxy', relation: 'Indicative response headers' })
  }
  return { nodes, edges }
}

export function canonicalInfrastructure(snapshot: InvestigationSnapshot, legacy: ReturnType<typeof infrastructureGraph>) {
  const old = new Map(legacy.nodes.map(node => [node.id, node]))
  const categories: Record<string, NodeKind> = { subdomain: 'domain', ip: 'address', asn: 'network', prefix: 'network',
    organization: 'server', certificate: 'storage', technology: 'application', url: 'web' }
  const root = snapshot.target.entity_id
  const favored = new Set(legacy.nodes.map(node => node.id))
  const entities = [...snapshot.entities].sort((a, b) => (
    Number(b.id === root) - Number(a.id === root) || Number(favored.has(b.id)) - Number(favored.has(a.id))
  )).slice(0, 32)
  const nodes = entities.map<InfrastructureNode>((entity, index) => {
    const previous = old.get(entity.id)
    return { id: entity.id, title: previous?.title ?? entity.key,
      kind: previous?.kind ?? categories[entity.kind] ?? 'network',
      position: previous?.position ?? [(index % 7 - 3) * 2.3, 0, -5 - Math.floor(index / 7) * 2.3],
      evidence: { ...previous?.evidence, ...entity.attributes, entity_id: entity.id, canonical_kind: entity.kind,
        observations: snapshot.observations.filter(observation => observation.entity_id === entity.id) },
    }
  })
  const visible = new Set(nodes.map(node => node.id))
  const edges = snapshot.relationships.filter(edge => visible.has(edge.from) && visible.has(edge.to))
    .map(edge => ({ ...edge, relation: edge.kind.replaceAll('_', ' ') }))
  return { nodes, edges }
}

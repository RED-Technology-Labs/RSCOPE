import type { Event, Payload } from '../core-types/model'
import { investigationEvidence } from '../domain-investigation/evidence'

export type NodeKind = 'domain' | 'address' | 'resolver' | 'web' | 'proxy' | 'client' | 'server' | 'application' | 'database' | 'cache' | 'queue' | 'load-balancer' | 'network' | 'storage' | 'container'
export type InfrastructureNode = { id: string; title: string; kind: NodeKind; evidence: Payload; position: [number, number, number] }
export type InfrastructureEdge = { from: string; to: string; relation: string }

export function infrastructureGraph(events: Event[]) {
  const { domain, addresses, response, indicators } = investigationEvidence(events)
  const nodes: InfrastructureNode[] = []
  const edges: InfrastructureEdge[] = []
  if (!domain) return { nodes, edges }
  nodes.push({ id: 'domain', title: domain, kind: 'domain', position: [0, 0, 0], evidence: { domain, source: 'Investigation request' } })
  const visible = addresses.slice(0, 18)
  for (const [index, { ip, ...record }] of visible.entries()) {
    const row = Math.floor(index / 6)
    const offset = index % 6 - (Math.min(6, visible.length - row * 6) - 1) / 2
    nodes.push({ id: ip, title: ip, kind: 'address', position: [offset * 2.1, 0, 3 + row * 2.5], evidence: { ip, ...record } })
    edges.push({ from: 'domain', to: ip, relation: 'Resolves to' })
  }
  const resolvers = [...new Set(addresses.flatMap(a => a.observations.map(o => o.source)))].filter(Boolean).slice(0, 3)
  for (const [index, resolver] of resolvers.entries()) {
    nodes.push({ id: resolver, title: resolver, kind: 'resolver', position: [(index - (resolvers.length - 1) / 2) * 2.25, 0, -2.8],
      evidence: { source: resolver, observations: addresses.flatMap(a => a.observations.filter(o => o.source === resolver).map(o => ({ address: a.ip, ...o }))) } })
    edges.push({ from: resolver, to: 'domain', relation: 'Observed DNS answers' })
  }
  if (response) {
    nodes.push({ id: 'web', title: 'HTTP endpoint', kind: 'web', position: [4, 0, -.7], evidence: response })
    edges.push({ from: 'domain', to: 'web', relation: 'Observed response' })
  }
  if (indicators.length) {
    nodes.push({ id: 'proxy', title: 'Proxy / CDN evidence', kind: 'proxy', position: [5, 0, -3.4],
      evidence: { confidence: 'indicative', source: response?.source, headers: Object.fromEntries(indicators) } })
    edges.push({ from: 'web', to: 'proxy', relation: 'Indicative response headers' })
  }
  return { nodes, edges }
}

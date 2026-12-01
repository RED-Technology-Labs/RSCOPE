import { ChevronRight } from 'lucide-react'
import { investigationEvidence } from '../../../modules/domain-investigation/evidence'
import type { Event, Payload } from '../../../modules/core-types/model'
import { inspect } from '../../stores/workspace'
import type { InvestigationSnapshot } from '../../../modules/core-types/investigation'
import { addressEntityId } from '../../../modules/core-types/entity-identity'
import { useInvestigationSnapshot } from './useInvestigationSnapshot'

export const evidenceViews = ['DNS Records', 'Registration', 'Subdomains', 'IP & ASN', 'ASN & BGP', 'Hosting', 'HTTP / HTTPS', 'TLS Certificates', 'CDN, Proxy & WAF', 'Mail', 'Technology', 'Network Exposure', 'Evidence'] as const
export const domainViews = ['Overview', ...evidenceViews, 'Relationships & Graph', 'Sources & Datasets', 'Investigation History'] as const
export type DomainView = typeof domainViews[number]
type Section = typeof evidenceViews[number]
type Item = { title: string; caption?: string; data: Payload }
function evidence(stage: Event): Payload {
  return { ...stage.data, at: stage.at, status: stage.status, sequence: stage.sequence }
}

function buildView(view: Section, events: Event[]): { items: Item[]; note: string } {
  const { addresses } = investigationEvidence(events)
  const terminal = (name: string) => events.findLast(event => event.stage === name && event.status !== 'started')
  const fromStage = (name: string, title = name): Item[] => {
    const event = terminal(name)
    return event ? [{ title, caption: new Date(event.at).toLocaleTimeString() + ' | ' + event.status, data: evidence(event) }] : []
  }
  const web = terminal('Web')
  const requests = (['https', 'http'] as const).flatMap(protocol =>
    ((web?.data?.[protocol]?.chain ?? []) as Payload[]).map((row): Payload => ({ ...row, protocol }))
  )
  const enrich = (data: Payload) => ({ ...data, at: web?.at, sequence: web?.sequence })
  switch (view) {
    case 'Network Exposure':
      return { items: [], note: 'Public web endpoints supported by recorded HTTP or HTTPS responses. Coverage is limited to the measured origin.' }
    case 'DNS Records':
      return { items: fromStage('DNS'), note: 'Inspect resolver results, record values, TTLs and query outcomes.' }
    case 'Registration':
      return { items: fromStage('Registration'), note: 'Registration evidence comes from the authoritative RDAP service and can contain redacted fields.' }
    case 'ASN & BGP':
    case 'Hosting': {
      const hosting = terminal('Hosting')
      const records = (hosting?.data?.records ?? []) as Payload[]
      const routing = view === 'ASN & BGP'
      return {
        items: [...records.map(row => ({
          title: row.ip,
          caption: routing ? row.routing?.response?.data?.prefix ?? 'Routing prefix unavailable' : row.geo?.record?.country ?? 'Location unavailable',
          data: { ...row, at: hosting?.at, sequence: hosting?.sequence, entity_id: addressEntityId(row.ip), investigation_id: hosting?.id },
        })), ...fromStage('Hosting', 'Hosting collection')],
        note: routing ? 'RIPEstat observations report the current covering prefix and origin ASN when available.' : 'Public allocation, reverse DNS and approximate location evidence.',
      }
    }
    case 'IP & ASN':
      return { items: addresses.map<Item>(address => {
        const asns = address.hosting?.routing?.response?.data?.asns
        const geo = address.hosting?.geo?.record
        const context = [address.family, ...(Array.isArray(asns) ? asns.map(asn => 'AS' + asn) : []), geo?.country ? geo.country + ' (approximate)' : ''].filter(Boolean)
        return { title: address.ip, caption: context.join(' | '), data: {
          ...address, entity_id: addressEntityId(address.ip), investigation_id: events.at(-1)?.id, geo_classification: geo ? 'estimated' : null,
        } }
      }).concat(fromStage('Hosting', 'Hosting collection').filter(item => item.data.status !== 'completed')),
      note: 'Addresses come from DNS evidence. ASN and approximate GeoIP enrichment may be unavailable.' }
    case 'HTTP / HTTPS':
      return { items: [...requests.map(row => ({
        title: row.source ?? row.protocol.toUpperCase(),
        caption: 'HTTP ' + row.status + (typeof row.header_ms === 'number' ? ' | ' + row.header_ms + ' ms' : ''),
        data: enrich(row),
      })), ...fromStage('Web', 'Web collection')], note: 'Request and redirect evidence includes response headers, timings and source errors.' }
    case 'TLS Certificates':
      return { items: requests.flatMap(row => row.certificate ? [{
        title: row.certificate.subject || 'Verified leaf certificate',
        caption: row.certificate.issuer,
        data: enrich({ ...row.certificate, source: row.source, classification: 'observed' }),
      }] : []), note: 'Only verified HTTPS leaf certificates are shown here. Connection errors are in HTTP / HTTPS.' }
    case 'CDN, Proxy & WAF':
      return { items: requests.flatMap(row => {
        const headers = Object.fromEntries(Object.entries(row.headers ?? {}).filter(([name]) =>
          ['via','cf-ray','x-vercel-id','x-amz-cf-id','x-served-by'].includes(name)))
        return Object.keys(headers).length ? [{ title: row.source ?? row.protocol, caption: 'Indicative response headers',
          data: enrich({ source: row.source, headers, classification: 'inferred', waf: 'Unverified' }) }] : []
      }), note: 'Proxy and CDN signals come from recorded HTTP headers. WAF identity requires independent evidence.' }
    case 'Technology':
      return { items: requests.flatMap(row => {
        const technologies = (row.technology_indicators ?? []) as Payload[]
        const proxy = Object.entries(row.headers ?? {}).filter(([name]) =>
          ['via','cf-ray','x-vercel-id','x-amz-cf-id','x-served-by'].includes(name))
        const indicators: Item[] = technologies.map(tech => ({
          title: tech.product ?? tech.header,
          caption: tech.confidence,
          data: enrich({ ...tech, source: row.source, classification: tech.product ? 'inferred' : 'observed' }),
        }))
        return proxy.length ? [...indicators, {
          title: 'CDN / proxy indicators', caption: 'Indicative headers',
          data: enrich({ source: row.source, headers: Object.fromEntries(proxy), classification: 'inferred' }),
        }] : indicators
      }), note: 'Technology and proxy indicators describe the evidence observed in collected responses.' }
    case 'Subdomains': {
      const ct = terminal('Certificates')
      return { items: [...fromStage('Certificates', 'Certificate Transparency collection'),
        ...Object.entries(ct?.data?.names ?? {}).map(([name, observation]) => ({
          title: name, caption: 'Certificate Transparency | historical observation',
          data: { ...(observation as Payload), source: ct?.data?.source ?? 'crt.sh', at: ct?.at, classification: 'observed' },
        })),
      ], note: 'Names come from Certificate Transparency when the source responds. Discovery is bounded.' }
    }
    case 'Mail':
      return { items: fromStage('Mail'), note: 'Mail collection includes MX, TXT and available policy records.' }
    case 'Evidence':
      return { items: events.slice().reverse().map(event => ({
        title: event.stage, caption: new Date(event.at).toLocaleTimeString() + ' | ' + event.status, data: evidence(event),
      })), note: 'Open any recorded event to inspect its source, timestamp and raw payload.' }
  }
}

function discoveredNames(snapshot: InvestigationSnapshot): Item[] {
  const sources = new Map(snapshot.sources.map(source => [source.id, source.name]))
  const addresses = new Map(snapshot.entities.filter(entity => entity.kind === 'ip').map(entity => [entity.id, entity.key]))
  return snapshot.entities.filter(entity => entity.kind === 'subdomain').map(entity => {
    const relationships = snapshot.relationships.filter(edge => edge.from === entity.id || edge.to === entity.id)
    const support = new Set(relationships.flatMap(edge => edge.observation_ids))
    const observations = snapshot.observations.filter(observation => observation.entity_id === entity.id || support.has(observation.id))
    const attributed = [...new Set(observations.map(observation => sources.get(observation.source_id) ?? observation.source_id))]
    const resolved = relationships.filter(edge => edge.kind === 'resolves_to' && edge.from === entity.id).flatMap(edge => addresses.get(edge.to) ?? [])
    return { title: entity.key, caption: attributed.join(' · '), data: {
      ...entity.attributes, entity_id: entity.id, investigation_id: snapshot.investigation.id,
      dns_status: resolved.length ? 'Addresses observed by a resolver' : 'No recorded address evidence',
      addresses: resolved, sources: attributed, observations, relationships,
    } }
  })
}

function observedServices(snapshot: InvestigationSnapshot): Item[] {
  return snapshot.entities.filter(entity => entity.kind === 'service').map(entity => {
    const relationships = snapshot.relationships.filter(edge => edge.to === entity.id && edge.kind === 'observed_web_service')
    const evidence = new Set(relationships.flatMap(edge => edge.observation_ids))
    return { title: entity.key, caption: 'HTTP response observed', data: {
      ...entity.attributes, entity_id: entity.id, investigation_id: snapshot.investigation.id,
      relationships, observations: snapshot.observations.filter(observation => evidence.has(observation.id)),
    } }
  })
}

export function DomainEvidence({ view, events, replaying }: { view: Section; events: Event[]; replaying: boolean }) {
  const latest = events.at(-1)
  const needsSnapshot = !replaying && (view === 'Subdomains' || view === 'Network Exposure')
  const result = useInvestigationSnapshot(needsSnapshot ? latest?.id : undefined, latest?.sequence ?? 0)
  const snapshot = result?.snapshot
  const fallback = buildView(view, events)
  const items = !snapshot ? fallback.items : view === 'Network Exposure' ? observedServices(snapshot)
    : [...fallback.items.slice(0, 1), ...discoveredNames(snapshot)]
  const note = view === 'Subdomains'
    ? 'Names can come from CT entries, recorded DNS answers or verified TLS certificates. A certificate name alone does not establish current DNS.'
    : view === 'Network Exposure' && replaying ? 'Return to the current run to inspect observed endpoints.' : fallback.note
  return <div className="domain-evidence" aria-label={view}>
    <h2>{view}</h2>
    <p>{note}</p>
    {result?.error && <p role="alert">{result.error}</p>}
    {items.length ? <div className="relationships">{items.map((item, index) => <button type="button"
      key={item.title + ':' + index} onClick={() => inspect({ title: item.title, data: item.data })}>
      <span>{item.title}</span><ChevronRight size={14}/>{item.caption && <small>{item.caption}</small>}
    </button>)}</div> : <p className="domain-evidence-empty">No evidence recorded for this view.</p>}
  </div>
}

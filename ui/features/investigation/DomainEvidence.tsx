import { ChevronRight } from 'lucide-react'
import { investigationEvidence } from '../../../modules/domain-investigation/evidence'
import type { Event, Payload } from '../../../modules/core-types/model'
import { inspect } from '../../stores/workspace'

export const domainViews = ['Overview', 'DNS Records', 'IP & ASN', 'Registration', 'HTTP / HTTPS', 'TLS Certificates', 'Technology', 'Subdomains', 'Mail', 'Evidence'] as const
export type DomainView = typeof domainViews[number]
type Section = Exclude<DomainView, 'Overview'>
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
    case 'DNS Records':
      return { items: fromStage('DNS'), note: 'Inspect resolver results, record values, TTLs and query outcomes.' }
    case 'Registration':
      return { items: fromStage('Registration'), note: 'Registration evidence comes from the authoritative RDAP service and can contain redacted fields.' }
    case 'IP & ASN':
      return { items: addresses.map<Item>(address => {
        const asns = address.hosting?.routing?.response?.data?.asns
        const geo = address.hosting?.geo?.record
        const context = [address.family, ...(Array.isArray(asns) ? asns.map(asn => 'AS' + asn) : []), geo?.country ? geo.country + ' (approximate)' : ''].filter(Boolean)
        return { title: address.ip, caption: context.join(' | '), data: { ...address, geo_classification: geo ? 'estimated' : null } }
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

export function DomainEvidence({ view, events }: { view: Section; events: Event[] }) {
  const { items, note } = buildView(view, events)
  return <div className="domain-evidence" aria-label={view}>
    <h2>{view}</h2>
    <p>{note}</p>
    {items.length ? <div className="relationships">{items.map((item, index) => <button type="button"
      key={item.title + ':' + index} onClick={() => inspect({ title: item.title, data: item.data })}>
      <span>{item.title}</span><ChevronRight size={14}/>{item.caption && <small>{item.caption}</small>}
    </button>)}</div> : <p className="domain-evidence-empty">No evidence recorded for this view.</p>}
  </div>
}

import { Globe2 } from 'lucide-react'
import { investigationEvidence } from '../../../modules/domain-investigation/evidence'
import type { Event } from '../../../modules/core-types/model'
import { update, useWorkspace } from '../../stores/workspace'
import { go } from '../../services/workspace.service'

export function InvestigationHeader({ events }: { events: Event[] }) {
  const { domain, run, dns, addresses, response, indicators } = investigationEvidence(events)
  const { id, active, replay } = useWorkspace()
  const status = run?.status === 'started' ? active === id || replay !== null ? 'running' : 'interrupted' : run?.status ?? 'ready'
  return <header className="investigation-header">
    <div className="domain-identity"><Globe2 size={22}/><div><div className="domain-name">
      <h1>{domain ?? 'Domain investigation'}</h1><span className="status-chip"><i className={status}/>{status}</span>
    </div><div className="domain-meta">
      {addresses.map(a => <button key={a.ip} title={a.family + ' resolved address'} onClick={() => update({ result: { title: a.ip, data: a } })}><small>{a.family}</small> {a.ip}</button>)}
      {!addresses.length && <span>{dns || (run && status !== 'running') ? 'DNS addresses unavailable' : domain ? 'Resolving addresses' : 'Search for a public domain'}</span>}
      {indicators.length > 0 && <button onClick={() => update({ result: { title: 'Proxy or CDN indicators', data: { source: response?.source, headers: Object.fromEntries(indicators), confidence: 'indicative' } } })}>Proxy / CDN evidence</button>}
      {response && <span>Response headers {response.header_ms} ms</span>}
    </div></div></div>
    <div className="domain-tools">
      <button disabled={!id} onClick={() => go('Infrastructure', id)}>Infrastructure</button>
      <button disabled={!id} onClick={() => go('JSON', id)}>View JSON</button>
    </div>
  </header>
}

import { Archive, Braces, Globe2, Network, Plus, Waypoints } from 'lucide-react'
import { investigationEvidence } from '../../../modules/domain-investigation/evidence'
import type { Event } from '../../../modules/core-types/model'
import { inspect, useWorkspace } from '../../stores/workspace'
import { go } from '../../services/workspace.service'
import { addressEntityId } from '../../../modules/core-types/entity-identity'

export function InvestigationHeader({ events, onNewInvestigation }: { events: Event[]; onNewInvestigation: () => void }) {
  const { domain, run, dns, addresses, response, indicators } = investigationEvidence(events)
  const { id, active, replay } = useWorkspace()
  const status = run?.status === 'started' ? active === id || replay !== null ? 'running' : 'interrupted' : run?.status ?? 'ready'
  return <header className="investigation-header">
    <div className="domain-identity"><Globe2 size={22}/><div><div className="domain-name">
      <h1>{domain ?? 'Domain investigation'}</h1><span className="status-chip"><i className={status}/>{status}</span>
    </div><div className="domain-meta">
      {addresses.map(a => <button key={a.ip} title={a.family + ' resolved address'} onClick={() => inspect({
        title: a.ip, data: { ...a, entity_id: addressEntityId(a.ip), investigation_id: id },
      })}><small>{a.family}</small> {a.ip}</button>)}
      {!addresses.length && <span>{dns || (run && status !== 'running') ? 'DNS addresses unavailable' : domain ? 'Resolving addresses' : 'Search for a public domain'}</span>}
      {indicators.length > 0 && <button onClick={() => inspect({ title: 'Proxy or CDN indicators', data: { source: response?.source, headers: Object.fromEntries(indicators), confidence: 'indicative' } })}>Proxy / CDN evidence</button>}
      {response && <span>Response headers {response.header_ms} ms</span>}
    </div></div></div>
    <div className="domain-tools">
      <button className="icon-button" aria-label="Saved investigations" onClick={() => go('History')}><Archive size={17}/></button>
      <button className="icon-button" aria-label="New investigation" disabled={!!active} onClick={onNewInvestigation}><Plus size={17}/></button>
      <button className="icon-button" aria-label="Globe" disabled={!id} onClick={() => go('Globe', id)}><Globe2 size={17}/></button>
      <button className="icon-button" aria-label="3D Timeline" disabled={!id} onClick={() => go('3D Timeline', id)}><Waypoints size={17}/></button>
      <button className="icon-button" aria-label="Investigation topology" disabled={!id} onClick={() => go('Infrastructure', id)}><Network size={17}/></button>
      <button className="icon-button" aria-label="View JSON" disabled={!id} onClick={() => go('JSON', id)}><Braces size={17}/></button>
    </div>
  </header>
}

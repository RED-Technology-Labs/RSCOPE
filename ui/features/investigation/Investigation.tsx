import { DomainEvidence, domainViews, type DomainView } from './DomainEvidence'
import { InvestigationHeader } from './InvestigationHeader'
import { Activity, ArrowUpRight, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Scene } from '../../scene3d/Scene'
import { go, visible } from '../../services/workspace.service'
import { stages, type Payload } from '../../../modules/core-types/model'
import { inspect, useWorkspace } from '../../stores/workspace'
import { DomainSources } from './DomainSources'
import { History } from '../history/History'
export function Investigation({ onNewInvestigation }: { onNewInvestigation: () => void }) {
  const state = useWorkspace()
  const events = visible(state)
  const domain = events.find(e => e.stage === 'Investigation')?.data?.domain
  const latest = events.at(-1)
  const running = !!state.active && state.active === state.id
  const [view, setView] = useState<DomainView>('Overview')
  const [tab, setTab] = useState<'Stages' | 'Relationships'>('Stages')
  const hosting = events.find(e => e.stage === 'Hosting' && e.status === 'completed')?.data?.records ?? []
  const dns = events.find(e => e.stage === 'DNS' && e.status === 'completed')?.data?.observations ?? []
  const certs = events.find(e => e.stage === 'Certificates' && e.status === 'completed')?.data?.names ?? {}
  return <div className="investigation">
    <InvestigationHeader events={events} onNewInvestigation={onNewInvestigation}/>
    <nav className="domain-view-nav" aria-label="Domain intelligence">
      {domainViews.map(section => <button type="button" key={section} aria-pressed={section === view} onClick={() => setView(section)}>{section}</button>)}
    </nav>
    <Scene/>
    <section className="progress">
      {view === 'Overview' ? <>
      <div className="section-caption"><Activity size={15}/> Investigation</div>
      <p>{running ? 'Collecting observations' : latest ? 'Review collected evidence by stage.' : 'Enter a public domain to collect DNS, registration, hosting, web, and certificate evidence.'}</p>
      {domain && <dl className="domain-overview-summary">
        <div><dt>Started</dt><dd>{new Date(events[0].at).toLocaleString()}</dd></div>
        <div><dt>Stages recorded</dt><dd>{stages.filter(stage => events.some(event => event.stage === stage && event.status !== 'started')).length} / {stages.length}</dd></div>
        {latest && <div><dt>Last event</dt><dd>{new Date(latest.at).toLocaleString()}</dd></div>}
      </dl>}
      <div className="switcher">{(['Stages','Relationships'] as const).map(t => <button key={t} className={tab === t ? 'chosen' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'Stages' ? <ol className="stages">{stages.map(stage => {
        const event = events.findLast(e => e.stage === stage)
        const status = event?.status === 'started' ? running || state.replay !== null ? 'running' : 'interrupted' : event?.status ?? 'pending'
        return <li key={stage}><button disabled={!event} onClick={() => event && inspect({ title: stage, data: { status: event.status, at: event.at, ...event.data } })}>
          <i className={status}/><span>{stage}<small>{status}</small></span>{event?.data && <ChevronRight size={14}/>}
        </button></li>
      })}</ol> : <div className="relationships">
        {hosting.map((item: Payload) => <button key={item.ip} onClick={() => inspect({ title: item.ip, data: item })}>{domain} <ArrowUpRight size={13}/> {item.ip}<small>Observed DNS address</small></button>)}
        {dns.filter((row: Payload) => row.rcode === undefined || row.rcode === 0).flatMap((row: Payload) => (row.answers ?? []).map((item: Payload, index: number) => <button key={row.source + row.type + row.name + index} onClick={() => inspect({ title: row.type, data: { ...item, source: row.source, name: row.name } })}>{row.type} <ArrowUpRight size={13}/> {item.data}<small>{row.source}</small></button>))}
        {Object.entries(certs).map(([name, data]) => <button key={name} onClick={() => inspect({ title: name, data: { source: 'crt.sh', ...(data as Payload) } })}>{name}<small>Certificate Transparency observation</small></button>)}
        {!hosting.length && !dns.length && !Object.keys(certs).length && <p>Relationships appear as evidence arrives.</p>}
      </div>}
      </> : view === 'Sources & Datasets' ? <DomainSources events={events} replaying={state.replay !== null}/>
        : view === 'Investigation History' ? <History embedded onOpen={() => setView('Overview')}/>
        : view === 'Relationships & Graph' ? <div className="domain-evidence" aria-label={view}>
          <h2>{view}</h2><div className="relationships">
            <button type="button" disabled={!state.id} onClick={() => go('Infrastructure', state.id)}>Open investigation topology<ArrowUpRight size={13}/></button>
            <button type="button" disabled={!state.id} onClick={() => go('Globe', state.id)}>Open geographic globe<ArrowUpRight size={13}/></button>
            <button type="button" disabled={!state.id} onClick={() => go('3D Timeline', state.id)}>Open investigation timeline<ArrowUpRight size={13}/></button>
            <button type="button" disabled={!state.id} onClick={() => go('JSON', state.id)}>Open evidence JSON<ArrowUpRight size={13}/></button>
          </div>
        </div> : <DomainEvidence view={view} events={events} replaying={state.replay !== null}/>}
    </section>
  </div>
}


import { InvestigationHeader } from './InvestigationHeader'
import { Activity, ArrowUpRight, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Scene } from '../../scene3d/Scene'
import { visible } from '../../services/workspace.service'
import { stages, type Payload } from '../../../modules/core-types/model'
import { update, useWorkspace } from '../../stores/workspace'
export function Investigation() {
  const state = useWorkspace()
  const events = visible(state)
  const domain = events.find(e => e.stage === 'Investigation')?.data?.domain
  const latest = events.at(-1)
  const running = !!state.active && state.active === state.id
  const [tab, setTab] = useState<'Stages' | 'Relationships'>('Stages')
  const hosting = events.find(e => e.stage === 'Hosting' && e.status === 'completed')?.data?.records ?? []
  const dns = events.find(e => e.stage === 'DNS' && e.status === 'completed')?.data?.observations ?? []
  const certs = events.find(e => e.stage === 'Certificates' && e.status === 'completed')?.data?.names ?? {}
  return <div className="investigation">
    <InvestigationHeader events={events}/>
    <Scene/>
    <section className="progress">
      <div className="section-caption"><Activity size={15}/> Investigation</div>
      <p>{running ? 'Collecting observations' : latest ? 'Review collected evidence by stage.' : 'Enter a public domain to collect DNS, registration, hosting, web, and certificate evidence.'}</p>
      <div className="switcher">{(['Stages','Relationships'] as const).map(t => <button key={t} className={tab === t ? 'chosen' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'Stages' ? <ol className="stages">{stages.map(stage => {
        const event = events.findLast(e => e.stage === stage)
        const status = event?.status === 'started' ? running || state.replay !== null ? 'running' : 'interrupted' : event?.status ?? 'pending'
        return <li key={stage}><button disabled={!event?.data} onClick={() => event?.data && update({ result: { title: stage, data: event.data } })}>
          <i className={status}/><span>{stage}<small>{status}</small></span>{event?.data && <ChevronRight size={14}/>}
        </button></li>
      })}</ol> : <div className="relationships">
        {hosting.map((item: Payload) => <button key={item.ip} onClick={() => update({ result: { title: item.ip, data: item } })}>{domain} <ArrowUpRight size={13}/> {item.ip}<small>Observed DNS address</small></button>)}
        {dns.flatMap((row: Payload) => (row.answers ?? []).map((item: Payload, index: number) => <button key={row.source + row.type + index} onClick={() => update({ result: { title: row.type, data: { ...item, source: row.source, name: row.name } } })}>{row.type} <ArrowUpRight size={13}/> {item.data}<small>{row.source}</small></button>))}
        {Object.entries(certs).map(([name, data]) => <button key={name} onClick={() => update({ result: { title: name, data: { source: 'crt.sh', ...(data as Payload) } } })}>{name}<small>Certificate Transparency observation</small></button>)}
        {!hosting.length && !dns.length && !Object.keys(certs).length && <p>Relationships appear as evidence arrives.</p>}
      </div>}
    </section>
  </div>
}


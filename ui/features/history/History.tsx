import { Diff, Flag } from 'lucide-react'
import { useState } from 'react'
import { go, stored } from '../../services/workspace.service'
import type { Event, Payload, Run } from '../../../modules/core-types/model'
import { inspect, update, useWorkspace } from '../../stores/workspace'
export function History({ embedded = false, onOpen }: { embedded?: boolean; onOpen?: () => void } = {}) {
  const { runs, active } = useWorkspace()
  const [baseline, setBaseline] = useState('')
  const [error, setError] = useState('')
  async function open(run: Run) {
    try {
      const events = await stored(run.id)
      update({ id: run.id, events, replay: null, result: null })
      go('Investigation')
      onOpen?.()
    } catch (error) { setError(String(error)) }
  }
  async function compare(run: Run) {
    try {
      const signature = (events: Event[]) => Object.fromEntries(events.filter(e => e.status === 'completed' && e.data && e.stage !== 'Investigation').map(e => {
        const d = e.data!
        const answers = (d.observations ?? []).flatMap((row: Payload) => (row.answers ?? []).map((a: Payload) => [row.source, row.name, a.type, a.data].join(' | ')))
        const values = e.stage === 'Web' ? (d.https?.chain ?? []).flatMap((row: Payload) => [...(row.technology_indicators ?? []).map((item: unknown) => JSON.stringify(item)), ...(row.certificate ? [JSON.stringify(row.certificate)] : [])])
          : e.stage === 'Hosting' ? d.records.map((r: Payload) => r.ip)
          : e.stage === 'Certificates' ? Object.keys(d.names) : answers
        return [e.stage, new Set<string>(values)]
      }))
      const previous = signature(await stored(baseline))
      const current = signature(await stored(run.id))
      const comparison = Object.fromEntries([...new Set([...Object.keys(previous), ...Object.keys(current)])].map(stage => {
        const before = previous[stage]
        const after = current[stage]
        return [stage, before && after ? { added: [...after].filter(x => !before.has(x)), removed: [...before].filter(x => !after.has(x)) } : { status: 'Snapshot evidence unavailable' }]
      }))
      inspect({ title: 'Snapshot comparison', data: comparison })
    } catch (error) { setError(String(error)) }
  }
  const Heading = embedded ? 'h2' : 'h1'
  return <section className={embedded ? 'domain-evidence domain-history' : 'page'}><Heading>Investigation history</Heading><p>Open stored observations or compare snapshots of the same domain.</p>
    {error && <p role="alert">{error}</p>}
    {runs.map(run => <div className="history-row" key={run.id}>
      <button disabled={!!active} onClick={() => void open(run)}>{run.domain}</button><span>{new Date(run.started).toLocaleString()}</span><span>{run.status}</span>
      <button className="icon-button" aria-label="Set baseline" aria-pressed={baseline === run.id} disabled={run.status !== 'completed'} onClick={() => setBaseline(run.id)}><Flag size={15}/></button>
      <button className="icon-button" aria-label="Compare" disabled={run.status !== 'completed' || baseline === run.id || !runs.some(r => r.id === baseline && r.domain === run.domain)} onClick={() => void compare(run)}><Diff size={15}/></button>
    </div>)}
    {!runs.length && <p>No investigations saved.</p>}
  </section>
}

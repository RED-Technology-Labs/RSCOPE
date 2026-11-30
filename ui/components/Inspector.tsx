import { useState } from 'react'
import { Crosshair } from 'lucide-react'
import { investigationEvidence } from '../../modules/domain-investigation/evidence'
import { useWorkspace } from '../stores/workspace'
function Evidence({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) return <span className="dim">Unavailable</span>
  if (typeof value !== 'object') return <span>{String(value)}</span>
  const entries = Object.entries(value)
  if (!entries.length) return <span className="dim">Empty</span>
  return <div className="evidence">{entries.map(([key, data]) => typeof data === 'object' && data !== null
    ? <EvidenceGroup key={key} label={Array.isArray(value) ? String(Number(key) + 1) : key.replaceAll('_', ' ')} value={data} depth={depth}/>
    : <div className="field" key={key}><span>{key.replaceAll('_', ' ')}</span><Evidence value={data} depth={depth + 1}/></div>)}</div>
}

function EvidenceGroup({ label, value, depth }: { label: string; value: object; depth: number }) {
  const [open, setOpen] = useState(depth === 0 && !Array.isArray(value))
  return <details open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{label} <span>{Object.keys(value).length}</span></summary>
    {open && <Evidence value={value} depth={depth + 1}/>}
  </details>
}

type DnsRow = { name?: string; source?: string; type?: string; status?: string; outcome?: string; rcode?: number; message?: string; answers?: { data: string; TTL?: number }[] }
function DnsEvidence({ rows }: { rows: DnsRow[] }) {
  if (!rows.length) return <p>No resolver responses were recorded.</p>
  return <div className="dns-evidence">{rows.map((row, index) => <section key={index}>
    <h3>{row.type} <span>{row.source}</span></h3>
    {row.message ? <p>{row.message}</p> : row.rcode === 3 ? <p>NXDOMAIN: name does not exist according to this resolver.</p>
      : typeof row.rcode === 'number' && row.rcode !== 0 ? <p>Resolver error (RCODE {row.rcode}).</p>
      : !row.answers?.length && <p>No records of this type were returned.</p>}
    {row.answers?.map((answer, index) => <div className="dns-answer" key={index}><code>{answer.data}</code>{answer.TTL !== undefined && <small>{answer.TTL} s TTL</small>}</div>)}
  </section>)}</div>
}

export function Inspector() {
  const result = useWorkspace(s => s.result)
  const events = useWorkspace(s => s.events)
  const { domain, run, addresses } = investigationEvidence(events)
  return result ? <div className="inspection" key={result.title}><h2>{result.title}</h2>{result.title === 'DNS' && Array.isArray(result.data.observations) && <DnsEvidence rows={result.data.observations}/>}<Evidence value={result.data}/></div> :
    <div className="empty"><Crosshair size={22}/><strong>{domain ?? 'Investigation overview'}</strong>
      {domain && <p>{run?.status ?? 'Recorded'} ? {addresses.length} observed addresses</p>}
      <p>Select a stage, event, or globe marker to inspect its evidence.</p></div>
}

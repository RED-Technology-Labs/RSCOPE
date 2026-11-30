import { Crosshair } from 'lucide-react'
import { useWorkspace } from '../stores/workspace'
function Evidence({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) return <span className="dim">Unavailable</span>
  if (typeof value !== 'object') return <span>{String(value)}</span>
  const entries = Object.entries(value)
  if (!entries.length) return <span className="dim">Empty</span>
  return <div className="evidence">{entries.map(([key, data]) => typeof data === 'object' && data !== null
    ? <details key={key} open={depth === 0 && !Array.isArray(data)}><summary>{Array.isArray(value) ? Number(key) + 1 : key.replaceAll('_', ' ')} <span>{Object.keys(data).length}</span></summary><Evidence value={data} depth={depth + 1}/></details>
    : <div className="field" key={key}><span>{key.replaceAll('_', ' ')}</span><Evidence value={data} depth={depth + 1}/></div>)}</div>
}

type DnsRow = { name?: string; source?: string; type?: string; status?: string; message?: string; answers?: { data: string; TTL?: number }[] }
function DnsEvidence({ rows }: { rows: DnsRow[] }) {
  const observations = rows.filter(row => row.answers?.length || row.message)
  if (!observations.length) return <p>No DNS records returned by the observed resolvers.</p>
  return <div className="dns-evidence">{observations.map((row, index) => <section key={index}>
    <h3>{row.type} <span>{row.source}</span></h3>
    {row.message && <p>{row.message}</p>}
    {row.answers?.map((answer, index) => <div className="dns-answer" key={index}><code>{answer.data}</code>{answer.TTL !== undefined && <small>{answer.TTL} s TTL</small>}</div>)}
  </section>)}</div>
}

export function Inspector() {
  const result = useWorkspace(s => s.result)
  return result ? <div className="inspection" key={result.title}><h2>{result.title}</h2>{result.title === 'DNS' && Array.isArray(result.data.observations) && <DnsEvidence rows={result.data.observations}/>}<Evidence value={result.data}/></div> : <div className="empty"><Crosshair size={22}/><strong>No selection</strong><p>Select a stage, event, or globe marker to inspect its evidence.</p></div>
}


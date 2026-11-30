import { Crosshair } from 'lucide-react'
import { useWorkspace } from '../stores/workspace'
function Evidence({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="dim">Unavailable</span>
  if (typeof value !== 'object') return <span>{String(value)}</span>
  const entries = Object.entries(value)
  if (!entries.length) return <span className="dim">Empty</span>
  return <div className="evidence">{entries.map(([key, data]) => typeof data === 'object' && data !== null
    ? <details key={key}><summary>{Array.isArray(value) ? Number(key) + 1 : key.replaceAll('_', ' ')} <span>{Object.keys(data).length}</span></summary><Evidence value={data}/></details>
    : <div className="field" key={key}><span>{key.replaceAll('_', ' ')}</span><Evidence value={data}/></div>)}</div>
}

export function Inspector() {
  const result = useWorkspace(s => s.result)
  return result ? <div className="inspection"><h2>{result.title}</h2><Evidence value={result.data}/></div> : <div className="empty"><Crosshair size={22}/><strong>No selection</strong><p>Select a stage, event, or globe marker to inspect its evidence.</p></div>
}


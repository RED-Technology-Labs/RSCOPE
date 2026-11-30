import { productNavigation, workspaceLabel } from '../app/product-navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import type { Run } from '../../modules/core-types/model'

type Result = { title: string; detail?: string; kind: string; action: () => void; disabled?: boolean }
type Props = { open: boolean; initialQuery?: string; close: () => void; workspaces: string[]; runs: Run[]; addresses: string[]; asns: string[]; recent: string[]; ready: boolean; investigate: (name: string) => void; openRun: (run: Run) => void; go: (title: string) => void; inspect: (type: string, value: string) => void }

export function CommandPalette(p: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (p.open) {
      if (!element.open) element.showModal()
      setQuery(p.initialQuery ?? '')
      setIndex(0)
      input.current?.focus()
    } else element.close()
  }, [p.open, p.initialQuery])
  const results = useMemo(() => {
    const value = query.trim()
    const needle = value.toLowerCase()
    const match = (...values: string[]) => values.some(v => v.toLowerCase().includes(needle))
    const results: Result[] = []
    const ip = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(value) || /^[0-9a-f:]+:[0-9a-f:]+$/i.test(value)
    const asn = /^AS\d+$/i.test(value)
    if (/[.\u3002\uff0e\uff61]/.test(value) && !ip) results.push({ title: value, kind: 'Domain', disabled: !p.ready, action: () => p.investigate(value) })
    if (ip) results.push({ title: value, kind: 'IP', detail: p.addresses.includes(value) ? 'Current evidence' : 'No current evidence', action: () => p.inspect('IP', value) })
    if (asn) results.push({ title: value.toUpperCase(), kind: 'ASN', detail: p.asns.includes(value.toUpperCase()) ? 'Current evidence' : 'No current evidence', action: () => p.inspect('ASN', value.toUpperCase()) })
    if (!value) for (const domain of p.recent) results.push({ title: domain, kind: 'Recent', disabled: !p.ready, action: () => p.investigate(domain) })
    for (const run of p.runs.filter(run => match(run.domain)).slice(0, 6)) results.push({ title: run.domain, detail: new Date(run.started).toLocaleString(), kind: 'Saved run', disabled: !p.ready, action: () => p.openRun(run) })
    for (const title of p.workspaces) {
      if (title === 'Settings') continue
      const label = productNavigation.find(entry => entry.destination === title)?.label ?? workspaceLabel(title)
      if (match(title, 'Open ' + label)) results.push({ title: 'Open ' + label, kind: 'Workspace', action: () => p.go(title) })
    }
    if (match('Settings', 'Preferences', 'Command')) results.push({ title: 'Open settings', kind: 'Command', action: () => p.go('Settings') })
    return results.slice(0, 14)
  }, [query, p])
  const enabled = results.flatMap((item, i) => item.disabled ? [] : [i])
  const selected = enabled.includes(index) ? index : enabled[0]
  function choose(item: Result) { if (!item.disabled) { p.close(); item.action() } }
  return <dialog ref={dialog} className="command-palette" aria-label="Global search" onCancel={e => { e.preventDefault(); p.close() }} onClick={e => { if (e.target === dialog.current) p.close() }} onKeyDown={e => {
    if (e.key === 'Escape') { e.preventDefault(); p.close() }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!enabled.length) return
      const offset = e.key === 'ArrowDown' ? 1 : -1
      const next = enabled[(enabled.indexOf(selected) + offset + enabled.length) % enabled.length]
      setIndex(next)
      document.getElementById('command-' + next)?.scrollIntoView({ block: 'nearest' })
    }
    if (e.key === 'Enter' && e.target === input.current && results[selected]) { e.preventDefault(); choose(results[selected]) }
  }}>
    <div className="command-input"><Search size={17}/><input ref={input} aria-label="Search domains, IPs, ASNs and workspaces" value={query} placeholder="Domain, IP, ASN, workspace or command" onChange={e => { setQuery(e.target.value); setIndex(0) }}/><kbd>Esc</kbd></div>
    <div className="command-results">{results.map((item, i) => <button id={'command-' + i} key={item.kind + i} className={i === selected ? 'selected' : ''} disabled={item.disabled} onClick={() => choose(item)}><span>{item.title}<small>{item.detail}</small></span><small>{item.kind}</small></button>)}
    {!results.length && <p>No matching saved investigations or commands.</p>}</div>
  </dialog>
}

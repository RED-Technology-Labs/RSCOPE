import { Braces, Code, Copy, Download, ListTree, Maximize2, Minimize2, Scan } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useEvidenceRun } from '../investigation/useEvidenceRun'
import { investigationEvidence } from '../../../modules/domain-investigation/evidence'
import { useWorkspace } from '../../stores/workspace'
import { storedSnapshot } from '../../services/workspace.service'
import type { InvestigationSnapshot } from '../../../modules/core-types/investigation'

type Row = { path: string; key: string; depth: number; value: unknown; group: boolean; preview: string }
const pageSize = 150
function rowsOf(value: unknown, open: ReadonlySet<string>, closed: ReadonlySet<string>, all: boolean, query: string, limit: number) {
  const rows: Row[] = []
  function visit(value: unknown, key: string, path: string, depth: number) {
    if (rows.length >= limit) return
    const group = typeof value === 'object' && value !== null
    const preview = group ? Array.isArray(value) ? '[' + value.length + ']' : '{' + Object.keys(value).length + '}' : JSON.stringify(value) ?? 'null'
    if (!query || (key + ' ' + preview).toLowerCase().includes(query)) rows.push({ path, key, depth, value, group, preview })
    if (group && (query || (all ? !closed.has(path) : open.has(path)))) {
      for (const [child, item] of Object.entries(value)) {
        visit(item, child, path + '/' + child.replaceAll('~', '~0').replaceAll('/', '~1'), depth + 1)
        if (rows.length >= limit) break
      }
    }
  }
  visit(value, 'document', '', 0)
  return rows
}

export function JsonExplorer() {
  const { resource, events, loading, error } = useEvidenceRun()
  const selection = useWorkspace(s => s.result)
  const [source, setSource] = useState<'events' | 'selection' | 'snapshot'>('events')
  const [snapshot, setSnapshot] = useState<{ id: string; revision: number; value?: InvestigationSnapshot | null; error?: string }>()
  const [mode, setMode] = useState<'tree' | 'formatted' | 'raw'>('tree')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(new Set(['']))
  const [closed, setClosed] = useState(new Set<string>())
  const [all, setAll] = useState(false)
  const [limit, setLimit] = useState(pageSize)
  const [selectedPath, setSelectedPath] = useState<string>()
  const [serialized, setSerialized] = useState('')
  const [notice, setNotice] = useState('')
  const filtered = useDeferredValue(query.trim().toLowerCase())
  const revision = events.at(-1)?.sequence ?? 0
  useEffect(() => {
    if (source !== 'snapshot' || !resource) return
    let active = true
    void storedSnapshot(resource).then(value => {
      if (active) setSnapshot({ id: resource, revision, value })
    }).catch(error => {
      if (active) setSnapshot({ id: resource, revision, error: String(error) })
    })
    return () => { active = false }
  }, [source, resource, revision])
  const observed = snapshot?.id === resource && snapshot?.revision === revision ? snapshot : undefined
  const value = source === 'snapshot' ? observed?.value ?? null : source === 'selection' ? selection?.data ?? null : events
  const selected = useMemo(() => {
    if (selectedPath === undefined) return undefined
    return selectedPath === '' ? value : selectedPath.slice(1).split('/').reduce<unknown>((object, key) =>
      object && typeof object === 'object' ? (object as Record<string, unknown>)[key.replaceAll('~1', '/').replaceAll('~0', '~')] : undefined, value)
  }, [selectedPath, value])
  const rows = useMemo(() => mode === 'tree' ? rowsOf(value, open, closed, all, filtered, limit + 1) : [], [value, open, closed, all, filtered, limit, mode])
  useEffect(() => {
    if (mode === 'tree') return
    const worker = new Worker(new URL('./serialize.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = e => setSerialized(e.data)
    worker.onerror = () => setNotice('JSON could not be formatted.')
    worker.postMessage({ value, pretty: mode === 'formatted' })
    return () => worker.terminate()
  }, [value, mode])
  async function copy(target: unknown) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(target, null, 2))
      setNotice('Copied to clipboard.')
    } catch (error) { setNotice(String(error)) }
  }
  function download() {
    const link = document.createElement('a')
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
    link.href = url
    link.download = (investigationEvidence(events).domain ?? 'rscope') + '.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('JSON export requested.')
  }
  function toggle(path: string) {
    const state = all ? closed : open
    const next = new Set(state)
    if (next.has(path)) next.delete(path)
    else next.add(path)
    ;(all ? setClosed : setOpen)(next)
  }
  return <section className="json-view">
    <header><h1>JSON data explorer</h1><span>{events.length} investigation events</span></header>
    {(loading || error || (!events.length && source === 'events')) && <p>{error ?? (loading ? 'Loading investigation' : 'Open an investigation to inspect its JSON.')}</p>}
    <div className="json-tools">
      <label>Evidence <select value={source} onChange={e => { setSource(e.target.value as typeof source); setSelectedPath(undefined); setSerialized('') }}>
        <option value="events">Investigation events</option><option value="snapshot" disabled={!resource}>Unified snapshot (references)</option><option value="selection" disabled={!selection}>Inspector selection</option>
      </select></label>
      <div className="json-modes">{([{ id:'tree', label:'Tree', icon:ListTree }, { id:'formatted', label:'Formatted', icon:Code }, { id:'raw', label:'Raw', icon:Braces }] as const).map(({ id, label, icon: Icon }) =>
        <button key={id} className="icon-button" aria-label={label} aria-pressed={mode === id} onClick={() => { if (mode !== id) { setSerialized(''); setMode(id) } }}><Icon size={15}/></button>)}</div>
      <button className="icon-button" aria-label="Copy selected JSON value" disabled={selected === undefined} onClick={() => void copy(selected)}><Scan size={15}/></button>
      <button className="icon-button" aria-label="Copy JSON" disabled={value === null} onClick={() => void copy(value)}><Copy size={15}/></button>
      <button className="icon-button" aria-label="Export JSON" disabled={value === null} onClick={download}><Download size={15}/></button>
    </div>
    <div className="json-tools">
      <input aria-label="Search within JSON" placeholder="Search within JSON" value={query} onChange={e => { setQuery(e.target.value); setLimit(pageSize); setMode('tree') }}/>
      <button className="icon-button" aria-label="Expand all" disabled={mode !== 'tree'} onClick={() => { setAll(true); setClosed(new Set()) }}><Maximize2 size={15}/></button>
      <button className="icon-button" aria-label="Collapse all" disabled={mode !== 'tree'} onClick={() => { setAll(false); setOpen(new Set()) }}><Minimize2 size={15}/></button>
      <span role="status">{source === 'snapshot' && !value ? observed?.error ?? (observed ? 'Snapshot unavailable.' : 'Loading snapshot…') : notice}</span>
    </div>
    {mode === 'tree' ? <div className="json-tree">{rows.slice(0, limit).map(row => <div key={row.path} className="json-row" style={{ paddingInlineStart: Math.min(row.depth, 18) * 15 + 8 }}>
      {row.group && <button aria-label={'Toggle ' + row.key} disabled={!!filtered} aria-expanded={all ? !closed.has(row.path) : open.has(row.path)} onClick={() => toggle(row.path)}>{(all ? !closed.has(row.path) : open.has(row.path)) ? '-' : '+'}</button>}
      <button className="json-value" aria-pressed={selectedPath === row.path} onClick={() => setSelectedPath(row.path)}><span>{row.key}</span> <code data-type={row.group ? 'group' : typeof row.value}>{row.preview}</code></button>
    </div>)}{rows.length > limit && <button className="json-more" onClick={() => setLimit(limit + pageSize)}>Show {pageSize} more rows</button>}
    {!rows.length && <p>No matching entries.</p>}</div> : <textarea className="json-raw" aria-label={mode + ' JSON'} readOnly value={serialized}/>}
  </section>
}

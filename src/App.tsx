import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import {
  Activity, Archive, ArrowUpRight, Bell, Box, Cable, ChevronDown, ChevronLeft, ChevronRight,
  CircleHelp, Crosshair, Database, Globe2, Grid2X2, Layers3, Library, List, Monitor, Network,
  PanelBottom, PanelRight, Pause, Play, Plus, Radar, RotateCcw, Search, Server, Settings2, Shield, X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ComponentType } from 'react'
import { Globe } from './Globe'
import { stages, time, type Event, type Payload, type Point, type Run } from './model'
import { update, useWorkspace } from './workspace'

type Preferences = { geo: boolean; expanded: boolean; inspector: boolean; bottom: boolean; height: number; tabs: string[]; module: string }
const defaults: Preferences = { geo: true, expanded: false, inspector: true, bottom: true, height: 174, tabs: ['Investigation'], module: 'Investigation' }
type ContentProps = { prefs: Preferences; change: (next: Partial<Preferences>) => void }
type Module = { title: string; icon: LucideIcon; workspace?: ComponentType<ContentProps>; inspector?: ComponentType; activity?: ComponentType }
const moduleRegistry: Module[] = [
  { title: 'Overview', icon: Grid2X2, workspace: Scene, inspector: Inspector, activity: ActivityPanel },
  { title: 'Investigation', icon: Radar, workspace: Investigation, inspector: Inspector, activity: ActivityPanel },
  { title: 'Internet Intelligence', icon: Network }, { title: 'Globe', icon: Globe2, workspace: Scene, inspector: Inspector, activity: ActivityPanel },
  { title: 'Local Systems', icon: Monitor }, { title: 'Linux Servers', icon: Server }, { title: 'Windows Systems', icon: Grid2X2 },
  { title: 'Hosting', icon: Layers3 }, { title: 'Databases', icon: Database }, { title: 'Docker', icon: Box },
  { title: 'Network', icon: Cable }, { title: 'Monitoring', icon: Activity }, { title: 'Performance', icon: Activity },
  { title: 'Security', icon: Shield }, { title: 'Scenarios', icon: Plus }, { title: 'Architecture', icon: Network },
  { title: 'Component Library', icon: Library }, { title: 'Learning Lab', icon: CircleHelp },
  { title: 'History', icon: Archive, workspace: History, inspector: Inspector, activity: ActivityPanel },
  { title: 'Alerts', icon: Bell }, { title: 'Plugins', icon: Box }, { title: 'Settings', icon: Settings2, workspace: Settings },
]
const go = (module: string) => update(s => ({ module, tabs: s.tabs.includes(module) ? s.tabs : [...s.tabs, module] }))
const loadHistory = () => invoke<Run[]>('history').then(runs => update({ runs }))
const stored = (id: string) => invoke<Event[]>('events', { id })

function visible(s: ReturnType<typeof useWorkspace.getState>) {
  return s.replay === null ? s.events : s.events.slice(0, s.replay)
}
function locationPoint(id: string, result: Payload, local = false): Point | null {
  const g = result?.record
  if (!g || typeof g.latitude !== 'number' || typeof g.longitude !== 'number' || !Number.isFinite(g.latitude) || !Number.isFinite(g.longitude) || Math.abs(g.latitude) > 90 || Math.abs(g.longitude) > 180) return null
  return { id, title: local ? 'Approximate public location' : id, latitude: g.latitude, longitude: g.longitude, local, data: result }
}
function Scene() {
  const { local, events, replay } = useWorkspace()
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [reset, setReset] = useState(0)
  const [focus, setFocus] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const points = useMemo(() => {
    const hosts = (replay === null ? events : events.slice(0, replay)).find(e => e.stage === 'Hosting' && e.status === 'completed')?.data?.records ?? []
    return [...(local ? [local] : []), ...hosts.flatMap((h: Payload) => {
      const p = locationPoint(h.ip, h.geo)
      return p ? [{ ...p, data: h }] : []
    })] as Point[]
  }, [local, events, replay])
  const selected = points.find(p => p.id === selectedId)
  return <section className="scene">
    <div className="scene-title"><Globe2 size={16}/><span>Infrastructure globe</span></div>
    <div className="view-tools">
      <button title={paused ? 'Resume rotation' : 'Pause rotation'} aria-label={paused ? 'Resume rotation' : 'Pause rotation'} onClick={() => setPaused(!paused)}>{paused ? <Play/> : <Pause/>}</button>
      <button title="Focus selected marker" aria-label="Focus selected marker" disabled={!selected} onClick={() => setFocus(focus + 1)}><Crosshair/></button>
      <button title="Reset camera" aria-label="Reset camera" onClick={() => setReset(reset + 1)}><RotateCcw/></button>
    </div>
    <Globe points={points} selected={selected} onSelect={p => { setSelectedId(p.id); update({ result: { title: p.title, data: p.data } }) }} paused={paused} reset={reset} focus={focus}/>
    <div className="scene-foot"><span><i className={local ? 'ok' : ''}/>{local ? 'Approximate public location' : 'Public location unavailable'}</span><span>{points.some(p => !p.local) ? 'GeoIP relationships · approximate' : 'Drag to orbit · Scroll to zoom · Right-drag to pan'}</span></div>
  </section>
}

function Investigation() {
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
    <Scene/>
    <section className="progress">
      <div className="section-caption"><Activity size={15}/> Investigation</div>
      <h1>{domain || 'Domain investigation'}</h1>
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

function Evidence({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="dim">Unavailable</span>
  if (typeof value !== 'object') return <span>{String(value)}</span>
  const entries = Object.entries(value)
  if (!entries.length) return <span className="dim">Empty</span>
  return <div className="evidence">{entries.map(([key, data]) => typeof data === 'object' && data !== null
    ? <details key={key}><summary>{Array.isArray(value) ? Number(key) + 1 : key.replaceAll('_', ' ')} <span>{Object.keys(data).length}</span></summary><Evidence value={data}/></details>
    : <div className="field" key={key}><span>{key.replaceAll('_', ' ')}</span><Evidence value={data}/></div>)}</div>
}

function Inspector() {
  const result = useWorkspace(s => s.result)
  return result ? <div className="inspection"><h2>{result.title}</h2><Evidence value={result.data}/></div> : <div className="empty"><Crosshair size={22}/><strong>No selection</strong><p>Select a stage, event, or globe marker to inspect its evidence.</p></div>
}

function ActivityPanel() {
  const state = useWorkspace()
  const events = visible(state)
  const [mode, setMode] = useState('Events')
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing || state.replay === null || state.replay >= state.events.length) return
    const timeout = setTimeout(() => update({ replay: (state.replay ?? 0) + 1 }), 330)
    return () => clearTimeout(timeout)
  }, [playing, state.replay, state.events.length])
  return <><div className="activity-nav">
    {['Events','Logs','Metrics','Timeline'].map(t => <button key={t} onClick={() => setMode(t)} className={t === mode ? 'chosen' : ''}>{t}</button>)}
    {mode === 'Timeline' && <>
      <button disabled={!!state.active || !state.events.length} onClick={() => { update({ replay: 0, result: null }); setPlaying(true) }}>Replay</button>
      {state.replay !== null && <><button onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Resume'}</button><button onClick={() => { update({ replay: null }); setPlaying(false) }}>Exit replay</button></>}
    </>}
  </div>
  <div className="event-list">{(mode === 'Logs' ? events.filter(e => e.status === 'unavailable') : mode === 'Metrics' ? events.filter(e => e.stage === 'DNS' || e.stage === 'Web').filter(e => e.status === 'completed') : events.slice().reverse()).map(e => <button key={e.sequence} onClick={() => update({ result: { title: e.stage, data: { status: e.status, at: e.at, ...e.data } } })}>
    <time>{time(e.at)}</time><i className={e.status}/><strong>{e.stage}</strong><span>{e.status}</span><span>{e.data?.message ?? ''}</span>
  </button>)}{!events.length && <p>Investigation activity will appear here.</p>}</div></>
}

function History() {
  const { runs, active } = useWorkspace()
  const [baseline, setBaseline] = useState('')
  const [error, setError] = useState('')
  async function open(run: Run) {
    try {
      const events = await stored(run.id)
      update({ id: run.id, events, replay: null, result: null })
      go('Investigation')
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
      update({ result: { title: 'Snapshot comparison', data: comparison } })
    } catch (error) { setError(String(error)) }
  }
  return <section className="page"><h1>Investigation history</h1><p>Open stored observations or compare snapshots of the same domain.</p>
    {error && <p role="alert">{error}</p>}
    {runs.map(run => <div className="history-row" key={run.id}>
      <button disabled={!!active} onClick={() => void open(run)}>{run.domain}</button><span>{new Date(run.started).toLocaleString()}</span><span>{run.status}</span>
      <button disabled={run.status !== 'completed'} onClick={() => setBaseline(run.id)}>{baseline === run.id ? 'Baseline selected' : 'Set baseline'}</button>
      <button disabled={run.status !== 'completed' || baseline === run.id || !runs.some(r => r.id === baseline && r.domain === run.domain)} onClick={() => void compare(run)}>Compare</button>
    </div>)}
    {!runs.length && <p>No investigations saved.</p>}
  </section>
}
function Settings({ prefs, change }: ContentProps) {
  return <section className="page"><h1>Settings</h1><label className="setting"><input type="checkbox" checked={prefs.geo} onChange={e => change({ geo: e.target.checked })}/> Look up approximate public-IP location at startup</label><p>Uses ipwho.is. The lookup does not ask for device location.</p></section>
}

export function App() {
  const { module, tabs, active, events } = useWorkspace()
  const [prefs, setPrefs] = useState(defaults)
  const [loaded, setLoaded] = useState(false)
  const [ready, setReady] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const current = moduleRegistry.find(entry => entry.title === module)!
  const Workspace = current.workspace
  const Details = current.inspector
  const Bottom = current.activity
  function change(next: Partial<Preferences>) { setPrefs(prev => ({ ...prev, ...next })) }
  useEffect(() => {
    let alive = true
    const subscription = listen<Event>('investigation', ({ payload }) => {
      const s = useWorkspace.getState()
      if (s.id === payload.id && !s.events.some(e => e.sequence === payload.sequence)) update({ events: [...s.events, payload] })
      if (payload.stage === 'Investigation' && payload.status !== 'started') {
        update({ active: '' })
        void loadHistory().catch(e => setError(String(e)))
      }
    })
    subscription.then(() => { if (alive) setReady(true) }).catch(e => setError(String(e)))
    invoke<Partial<Preferences>>('preferences').then(saved => {
      if (!alive) return
      const next = { ...defaults, ...saved }
      const allowed = (title: string) => moduleRegistry.some(m => m.title === title)
      next.tabs = next.tabs.filter(allowed)
      next.module = allowed(next.module) ? next.module : defaults.module
      setPrefs(next)
      update({ tabs: [...new Set([...next.tabs, next.module])], module: next.module })
      setLoaded(true)
    }).catch(e => setError(String(e)))
    void loadHistory().catch(e => setError(String(e)))
    return () => { alive = false; void subscription.then(off => off()).catch(() => {}) }
  }, [])
  useEffect(() => {
    if (!loaded) return
    const timeout = setTimeout(() => { void invoke('preferences', { value: { ...prefs, tabs, module } }).catch(e => setError(String(e))) }, 200)
    return () => clearTimeout(timeout)
  }, [loaded, prefs, tabs, module])
  useEffect(() => {
    if (!loaded) return
    let alive = true
    if (prefs.geo) void invoke<Payload>('location').then(value => { if (alive) update({ local: locationPoint('local', value, true) }) }).catch(() => { if (alive) update({ local: null }) })
    else update({ local: null })
    return () => { alive = false }
  }, [loaded, prefs.geo])
  async function submit() {
    const id = crypto.randomUUID()
    const previous = useWorkspace.getState()
    update({ id, active: id, events: [], result: null, replay: null })
    setError('')
    try {
      await invoke('investigate', { input, id })
      go('Investigation')
    } catch (e) {
      update({ id: previous.id, events: previous.events, result: previous.result, replay: previous.replay, active: '' })
      setError(String(e))
    }
  }
  const running = events.some(e => e.status === 'started') && active
  return <div className={'shell ' + (prefs.expanded ? 'expanded' : '')}>
    <aside className="rail"><button className="brand-mark" title="Toggle navigation" aria-label="Toggle navigation" onClick={() => change({ expanded: !prefs.expanded })}><Radar size={23}/>{prefs.expanded && <b>RSCOPE</b>}</button>
      <nav aria-label="Modules">{moduleRegistry.map(({ title, icon: Icon, workspace }) => <button key={title} title={title + (workspace ? '' : ' (planned)')} aria-label={title + (workspace ? '' : ' (planned)')} aria-current={module === title ? 'page' : undefined} onClick={() => go(title)}>
        <Icon size={17}/>{prefs.expanded && <span>{title}{!workspace && <small>Planned</small>}</span>}
      </button>)}</nav>
      <button className="rail-toggle" title="Toggle navigation" aria-label="Toggle navigation" onClick={() => change({ expanded: !prefs.expanded })}>{prefs.expanded ? <ChevronLeft/> : <ChevronRight/>}</button>
    </aside>
    <div className="surface">
      <header className="toolbar"><div className="identity"><strong>RSCOPE</strong><span>Workspace</span></div>
        <form onSubmit={e => { e.preventDefault(); if (ready && !active) void submit() }}><Search size={16}/><input aria-label="Public domain" value={input} placeholder="Enter a domain, e.g. example.com" onChange={e => setInput(e.target.value)} required/><button disabled={!ready || !!active}>Investigate <ArrowUpRight size={13}/></button></form>
        {active && <button onClick={() => { void invoke('cancel', { id: active }).catch(e => setError(String(e))) }}>Cancel</button>}
        <div className="layout-tools"><button title="Toggle inspector" aria-label="Toggle inspector" aria-pressed={prefs.inspector} onClick={() => change({ inspector: !prefs.inspector })}><PanelRight/></button><button title="Toggle activity panel" aria-label="Toggle activity panel" aria-pressed={prefs.bottom} onClick={() => change({ bottom: !prefs.bottom })}><PanelBottom/></button></div>
      </header>
      {error && <div className="error" role="alert">{error}<button aria-label="Dismiss error" onClick={() => setError('')}><X size={14}/></button></div>}
      <div className="tabs" aria-label="Workspace tabs">{tabs.map(title => <div className={module === title ? 'current' : ''} key={title}><button onClick={() => go(title)}>{title}</button>{tabs.length > 1 && <button aria-label={'Close ' + title} onClick={() => update(s => {
        const remaining = s.tabs.filter(t => t !== title)
        return { tabs: remaining, module: s.module === title ? remaining.at(-1)! : s.module }
      })}><X size={12}/></button>}</div>)}</div>
      <div className="body">
        <main><div className="module-content">{Workspace ? <Workspace prefs={prefs} change={change}/> : <section className="page"><h1>{module}</h1><p>This module is planned.</p></section>}</div>
        {prefs.bottom && Bottom && <section className="bottom" style={{ height: prefs.height }}>
          <div className="resize" role="separator" aria-label="Resize activity panel" aria-orientation="horizontal" tabIndex={0} onKeyDown={e => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); change({ height: Math.min(400, Math.max(100, prefs.height + (e.key === 'ArrowUp' ? 12 : -12))) }) }
          }} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.dataset.start = String(e.clientY + prefs.height) }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) change({ height: Math.min(400, Math.max(100, Number(e.currentTarget.dataset.start) - e.clientY)) }) }}/>
          <Bottom/>
        </section>}</main>
        {prefs.inspector && <aside className="inspector"><div className="panel-heading"><List size={15}/> Inspector<button title="Collapse inspector" aria-label="Collapse inspector" onClick={() => change({ inspector: false })}><ChevronDown size={15}/></button></div>{Details ? <Details/> : <div className="empty">No module selection</div>}</aside>}
      </div>
      <footer><span><i className={running ? 'running' : 'ok'}/>{running ? 'Investigation in progress' : 'Local workspace'}</span><span>RSCOPE 0.1.0</span></footer>
    </div>
  </div>
}

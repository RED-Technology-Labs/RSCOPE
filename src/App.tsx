import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import {
  Activity, Archive, ArrowUpRight, Bell, Box, Cable, ChevronDown, ChevronLeft, ChevronRight,
  CircleHelp, Database, Globe2, Grid2X2, Layers3, Library, List, Monitor, Network,
  PanelBottom, PanelRight, Plus, Radar, Search, Server, Settings2, Shield, X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type ComponentType } from 'react'
import { Scene } from './scene3d/Scene'
import { locationPoint } from './scene3d/location'
import { Investigation } from './features/investigation/Investigation'
import { ActivityPanel } from './features/investigation/ActivityPanel'
import { History } from './features/history/History'
import { Inspector } from './ui/Inspector'
import { go, loadHistory } from './app/workspace.service'
import type { Event, Payload } from './model'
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

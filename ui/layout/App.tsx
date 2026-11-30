import radarMark from '../../assets/icons/rscope-metal.svg'
import { TimelineWorkspace } from '../features/timeline/TimelineWorkspace'
import { ToolbarHint } from './ToolbarHint'
import { JsonExplorer } from '../features/explorer/JsonExplorer'
import { Infrastructure } from '../features/infrastructure/Infrastructure'
import { CommandPalette } from '../components/CommandPalette'
import { investigationEvidence } from '../../modules/domain-investigation/evidence'
import { stored } from '../services/workspace.service'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import {
  Activity, Archive, ArrowUpRight, Bell, Box, Cable, ChevronDown, ChevronLeft, ChevronRight,
  CircleHelp, Database, Globe2, Grid2X2, Layers3, Library, List, Monitor, Network,
  PanelBottom, PanelRight, Plus, Radar, Search, Server, Settings2, Shield, Square, Waypoints, X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type ComponentType } from 'react'
import { Scene } from '../scene3d/Scene'
import { locationPoint } from '../../modules/globe-engine/location'
import { Investigation } from '../features/investigation/Investigation'
import { ActivityPanel } from '../features/investigation/ActivityPanel'
import { History } from '../features/history/History'
import { WorkspaceTabs } from '../components/WorkspaceTabs'
import { defaultTab, restoreTabs, type WorkspaceTab } from '../app/workspace.types'
import { Inspector } from '../components/Inspector'
import { go, loadHistory } from '../services/workspace.service'
import type { Event, Payload } from '../../modules/core-types/model'
import { inspect, update, useWorkspace } from '../stores/workspace'

type Preferences = { geo: boolean; expanded: boolean; inspector: boolean; bottom: boolean; height: number; tabs: (string | WorkspaceTab)[]; module: string; tabId: string; recent: string[]; lastRunId: string }
const defaults: Preferences = { geo: true, expanded: true, inspector: true, bottom: true, height: 174, tabs: [defaultTab], module: 'Investigation', tabId: defaultTab.id, recent: [], lastRunId: '' }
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
  { title: 'JSON', icon: List, workspace: JsonExplorer, inspector: Inspector },
  { title: 'Infrastructure', icon: Network, workspace: Infrastructure, inspector: Inspector, activity: ActivityPanel },
  { title: '3D Timeline', icon: Waypoints, workspace: TimelineWorkspace, inspector: Inspector, activity: ActivityPanel },
  { title: 'History', icon: Archive, workspace: History, inspector: Inspector, activity: ActivityPanel },
  { title: 'Alerts', icon: Bell }, { title: 'Plugins', icon: Box }, { title: 'Settings', icon: Settings2, workspace: Settings },
]
function Settings({ prefs, change }: ContentProps) {
  return <section className="page"><h1>Settings</h1><label className="setting"><input type="checkbox" checked={prefs.geo} onChange={e => change({ geo: e.target.checked })}/> Look up approximate public-IP location at startup</label><p>Uses ipwho.is. The lookup does not ask for device location.</p></section>
}

export function App() {
  const { module, tabs, tabId, active, events, runs, id, inspectorOpen } = useWorkspace()
  const [prefs, setPrefs] = useState(defaults)
  const [loaded, setLoaded] = useState(false)
  const [ready, setReady] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [palette, setPalette] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState('')
  const evidence = investigationEvidence(events)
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
      const restored = restoreTabs(next.tabs, allowed)
      const selected = restored.find(t => t.id === saved.tabId) ?? restored.find(t => t.title === saved.module) ?? restored[0] ?? defaultTab
      setPrefs(next)
      update({ inspectorOpen: next.inspector, tabs: restored.length ? restored : [defaultTab], module: selected.title, tabId: selected.id })
      if (next.lastRunId) {
        void stored(next.lastRunId).then(events => {
          if (alive && !useWorkspace.getState().id && events.length) update({ id: next.lastRunId, events })
        }).catch(e => { if (alive) setError(String(e)) })
      }
      setLoaded(true)
    }).catch(e => setError(String(e)))
    void loadHistory().catch(e => setError(String(e)))
    return () => { alive = false; void subscription.then(off => off()).catch(() => {}) }
  }, [])
  useEffect(() => {
    if (!loaded) return
    const timeout = setTimeout(() => { void invoke('preferences', { value: { ...prefs, inspector: inspectorOpen, tabs, module, tabId, lastRunId: id || prefs.lastRunId } }).catch(e => setError(String(e))) }, 200)
    return () => clearTimeout(timeout)
  }, [loaded, prefs, tabs, module, tabId, id, inspectorOpen])
  useEffect(() => {
    if (!loaded) return
    let alive = true
    if (prefs.geo) void invoke<Payload>('location').then(value => { if (alive) update({ local: locationPoint('local', value, true) }) }).catch(() => { if (alive) update({ local: null }) })
    else update({ local: null })
    return () => { alive = false }
  }, [loaded, prefs.geo])
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteQuery(''); setPalette(open => !open) }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  async function openRun(run: import('../../modules/core-types/model').Run) {
    try {
      const events = await stored(run.id)
      if (useWorkspace.getState().active) return
      update({ id: run.id, events, replay: null, result: null })
      go('Investigation')
    } catch (error) { setError(String(error)) }
  }
  async function submit(value = input) {
    const id = crypto.randomUUID()
    const previous = useWorkspace.getState()
    update({ id, active: id, events: [], result: null, replay: null })
    setError('')
    try {
      await invoke('investigate', { input: value, id })
      update(state => ({ cameraReset: state.cameraReset + 1 }))
      change({ recent: [value, ...prefs.recent.filter(item => item !== value)].slice(0, 5) })
      go('Investigation')
    } catch (e) {
      update({ id: previous.id, events: previous.events, result: previous.result, replay: previous.replay, active: '' })
      setError(String(e))
    }
  }
  const running = events.some(e => e.status === 'started') && active
  return <div className={'shell ' + (prefs.expanded ? 'expanded' : '')}>
    <CommandPalette open={palette} initialQuery={paletteQuery} close={() => setPalette(false)} workspaces={moduleRegistry.filter(m => m.workspace).map(m => m.title)} runs={runs}
      ready={ready && !active} recent={prefs.recent} addresses={evidence.addresses.map(a => a.ip)}
      asns={evidence.addresses.flatMap(a => a.hosting?.routing?.response?.data?.asns ?? []).map(asn => 'AS' + asn)}
      investigate={value => void submit(value)} openRun={run => void openRun(run)} go={title => go(title, ['Infrastructure', 'JSON', '3D Timeline'].includes(title) ? useWorkspace.getState().id || undefined : undefined)}
      inspect={(type, value) => {
        const match = evidence.addresses.filter(a => type === 'IP' ? a.ip === value : (a.hosting?.routing?.response?.data?.asns ?? []).some((asn: unknown) => 'AS' + asn === value))
        if (!Details) go('Investigation')
        inspect({ title: value, data: match.length ? { addresses: match } : { status: 'No current investigation evidence', type } })
      }}/>
    <aside className="rail"><button className="brand-mark" aria-label="Toggle navigation" aria-expanded={prefs.expanded} onClick={() => change({ expanded: !prefs.expanded })}><img className="brand-icon" src={radarMark} alt=""/><span className="brand-wordmark" aria-hidden="true"><b>R-Scope</b><small>Domain Intelligence</small></span></button>
      <nav aria-label="Modules"> {moduleRegistry.map(({ title, icon: Icon, workspace }) => <button key={title} aria-label={title + (workspace ? '' : ' (planned)')} aria-current={module === title ? 'page' : undefined} onClick={() => go(title, ['Infrastructure', 'JSON', '3D Timeline'].includes(title) ? useWorkspace.getState().id || undefined : undefined)}>
        <Icon size={18}/><span className="rail-label" aria-hidden="true">{title}</span>
      </button>)}</nav>
      <button className="rail-toggle" aria-label="Toggle navigation" aria-expanded={prefs.expanded} onClick={() => change({ expanded: !prefs.expanded })}>{prefs.expanded ? <ChevronLeft/> : <ChevronRight/>}</button>
    </aside>
    <div className="surface">
      <header className="toolbar">
        <div className="workspace-tools"><WorkspaceTabs/><button className="icon-button" aria-label="Open workspace" onClick={() => { setPaletteQuery(''); setPalette(true) }}><Plus size={16}/></button></div>
        <form onSubmit={e => { e.preventDefault(); if (ready && !active) { if (input.trim().includes('.') && !/^(?:\d{1,3}\.){3}\d{1,3}$/.test(input.trim())) void submit(); else { setPaletteQuery(input.trim()); setPalette(true) } } }}>
          <Search size={17}/><input aria-label="Public domain" value={input} placeholder="Enter a domain, IP, ASN, or command" onChange={e => setInput(e.target.value)} required/>
          <button type="button" className="shortcut-key" aria-label="Global search" onClick={() => { setPaletteQuery(''); setPalette(true) }}><kbd>Ctrl + K</kbd></button>
          <button className="icon-button" aria-label="Investigate" disabled={!ready || !!active}><ArrowUpRight size={16}/></button>
        </form>
        <ToolbarHint/>
        <div className="layout-tools">
          {active && <button className="icon-button" aria-label="Cancel" onClick={() => { void invoke('cancel', { id: active }).catch(e => setError(String(e))) }}><Square size={15}/></button>}
          <button className="icon-button" aria-label="Toggle inspector" aria-pressed={inspectorOpen} onClick={() => update({ inspectorOpen: !inspectorOpen })}><PanelRight/></button>
          <button className="icon-button" aria-label="Toggle activity panel" aria-pressed={prefs.bottom} onClick={() => change({ bottom: !prefs.bottom })}><PanelBottom/></button>
          <button className="icon-button" aria-label="Open settings" onClick={() => go('Settings')}><Settings2 size={16}/></button>
        </div>
      </header>
      {error && <div className="error" role="alert">{error}<button aria-label="Dismiss error" onClick={() => setError('')}><X size={14}/></button></div>}
      <div className="body">
        <main><div className="module-content" id="workspace-panel" role="tabpanel" key={tabId}>{Workspace ? <Workspace prefs={prefs} change={change}/> : <section className="page"><h1>{module}</h1><p>This module is planned.</p></section>}</div>
        {prefs.bottom && Bottom && <section className="bottom" style={{ height: prefs.height }}>
          <div className="resize" role="separator" aria-label="Resize activity panel" aria-orientation="horizontal" tabIndex={0} onKeyDown={e => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); change({ height: Math.min(400, Math.max(100, prefs.height + (e.key === 'ArrowUp' ? 12 : -12))) }) }
          }} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.dataset.start = String(e.clientY + prefs.height) }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) change({ height: Math.min(400, Math.max(100, Number(e.currentTarget.dataset.start) - e.clientY)) }) }}/>
          <Bottom/>
        </section>}</main>
        {inspectorOpen && <aside className="inspector"><div className="panel-heading"><List size={15}/> Inspector<button aria-label="Collapse inspector" onClick={() => update({ inspectorOpen: false })}><ChevronDown size={15}/></button></div>{Details ? <Details/> : <div className="empty">No module selection</div>}</aside>}
      </div>
      <footer><span><i className={running ? 'running' : 'ok'}/>{running ? 'Investigation in progress' : 'Local workspace'}</span><span>RSCOPE 0.1.0</span></footer>
    </div>
  </div>
}

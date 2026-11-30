import { Activity, ChartNoAxesColumn, Layers3, List, Pause, Play, RotateCcw, ShieldCheck, Waypoints, X } from 'lucide-react'
import { investigationEvidence } from '../../../modules/domain-investigation/evidence'
import { stages, type Event } from '../../../modules/core-types/model'
import { useEvidenceRun } from './useEvidenceRun'
import { useEffect, useState } from 'react'
import { visible } from '../../services/workspace.service'
import { time } from '../../../modules/core-types/model'
import { inspect, update, useWorkspace } from '../../stores/workspace'
export function ActivityPanel() {
  const state = useWorkspace()
  const evidence = useEvidenceRun()
  const [mode, setMode] = useState('Events')
  const events = evidence.events
  const observed = investigationEvidence(events)
  const coverage = stages.map(stage => ({ stage, state: events.findLast(event => event.stage === stage)?.status ?? 'pending' }))
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!evidence.isCurrent || !playing || state.replay === null || state.replay >= state.events.length) return
    const timeout = setTimeout(() => update({ replay: (state.replay ?? 0) + 1 }), 330)
    return () => clearTimeout(timeout)
  }, [evidence.isCurrent, playing, state.replay, state.events.length])
  const side = mode === 'Logs' ? { icon: List, title: 'Collector logs', rows: events.filter(event =>
    event.stage !== 'Investigation' || event.status === 'unavailable' || event.status === 'cancelled').reverse(), empty: 'No collector log entries yet.' }
    : mode === 'Metrics' ? { icon: ChartNoAxesColumn, title: 'DNS and HTTP metrics', rows: events.filter(event =>
      ['DNS', 'Web'].includes(event.stage) && event.status !== 'started').reverse(), empty: 'No DNS or HTTP measurements yet.' }
    : mode === 'Timeline' ? { icon: Waypoints, title: 'Investigation timeline', rows: evidence.isCurrent ? visible(state) : events,
      empty: state.replay === 0 ? 'Replay is starting.' : 'No recorded timeline events yet.' }
    : null
  const unavailable = evidence.error ?? (evidence.loading ? 'Loading saved events.' : null)
  function openEvent(e: Event) {
    inspect({ title: e.stage, data: { status: e.status, at: e.at, ...e.data } })
  }
  return <><div className="activity-nav">
    {['Events','Logs','Metrics','Timeline'].map(t => <button key={t} onClick={() => {
      setMode(t)
      if (t !== 'Timeline' && evidence.isCurrent) { setPlaying(false); update({ replay: null }) }
    }} aria-pressed={t === mode} className={t === mode ? 'chosen' : ''}>{t}</button>)}
    {mode === 'Timeline' && evidence.isCurrent && <>
      <button className="icon-button" aria-label="Replay" disabled={!!state.active || !state.events.length} onClick={() => { update({ replay: 0, result: null }); setPlaying(true) }}><RotateCcw size={14}/></button>
      {state.replay !== null && <><button className="icon-button" aria-label={playing ? 'Pause' : 'Resume'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={14}/> : <Play size={14}/>}</button><button className="icon-button" aria-label="Exit replay" onClick={() => { update({ replay: null }); setPlaying(false) }}><X size={14}/></button></>}
    </>}
  </div>
  <div className={side ? "activity-grid has-activity-side" : "activity-grid"}>
  <section className="activity-card activity-measurements"><h2><Activity size={15}/> Measurements</h2><dl>
    <div><dt><button disabled={!observed.dns} onClick={() => observed.dns && inspect({ title: 'DNS', data: { status: observed.dns.status, at: observed.dns.at, ...observed.dns.data } })}>DNS addresses</button></dt><dd>{observed.dns ? observed.addresses.length : '-'}</dd></div>
    <div><dt><button disabled={!observed.response} onClick={() => observed.response && inspect({ title: 'HTTP response', data: observed.response })}>HTTP headers</button></dt><dd>{observed.response ? observed.response.header_ms + ' ms' : '-'}</dd></div>
    <div><dt>HTTP response</dt><dd>{observed.response?.status ?? '-'}</dd></div>
  </dl></section>
  <section className="activity-card trace-card"><h2><Layers3 size={15}/> Investigation activity</h2>
  <div className="event-list">{events.slice().reverse().map(e => <button key={e.sequence} onClick={() => openEvent(e)}>
    <time>{time(e.at)}</time><i className={e.status}/><strong>{e.stage}</strong><span>{e.status}</span><span>{e.data?.message ?? ''}</span>
  </button>)}{!events.length && <p>{unavailable ?? 'Investigation activity will appear here.'}</p>}</div></section>
  {side ? <section key={mode} className="activity-card activity-side" aria-label={side.title}>
    <h2><side.icon size={15}/> {side.title}</h2>
    <div className="activity-side-list">{side.rows.map(e => <button key={e.sequence} onClick={() => openEvent(e)}>
      <i className={e.status}/><strong>{e.stage}</strong><time>{time(e.at)}</time>
      <small>{e.data?.message ?? (mode === 'Metrics' && e.stage === 'Web' && observed.response ? observed.response.header_ms + ' ms' : mode === 'Metrics' && e.stage === 'DNS' && e.status === 'completed' ? observed.addresses.length + ' resolved addresses' : e.status)}</small>
    </button>)}{!side.rows.length && <p>{unavailable ?? side.empty}</p>}</div>
  </section> : <section className="activity-card activity-coverage"><h2><ShieldCheck size={15}/> Collector status</h2>
    <div className="collector-status">{coverage.map(item => <button key={item.stage} disabled={item.state === 'pending'} onClick={() => {
      const event = events.findLast(e => e.stage === item.stage)
      if (event) inspect({ title: item.stage, data: { status: event.status, at: event.at, ...event.data } })
    }}><i className={item.state}/><span>{item.stage}</span><small>{item.state}</small></button>)}</div>
  </section>}</div></>
}


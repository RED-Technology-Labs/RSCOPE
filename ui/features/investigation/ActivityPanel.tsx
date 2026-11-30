import { Activity, Layers3, Pause, Play, RotateCcw, ShieldCheck, X } from 'lucide-react'
import { investigationEvidence } from '../../../modules/domain-investigation/evidence'
import { stages } from '../../../modules/core-types/model'
import { useEvidenceRun } from './useEvidenceRun'
import { useEffect, useState } from 'react'
import { visible } from '../../services/workspace.service'
import { time } from '../../../modules/core-types/model'
import { inspect, update, useWorkspace } from '../../stores/workspace'
export function ActivityPanel() {
  const state = useWorkspace()
  const evidence = useEvidenceRun()
  const [mode, setMode] = useState('Events')
  const events = evidence.isCurrent && mode === 'Timeline' ? visible(state) : evidence.events
  const observed = investigationEvidence(events)
  const coverage = stages.map(stage => ({ stage, state: events.findLast(event => event.stage === stage)?.status ?? 'pending' }))
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!evidence.isCurrent || !playing || state.replay === null || state.replay >= state.events.length) return
    const timeout = setTimeout(() => update({ replay: (state.replay ?? 0) + 1 }), 330)
    return () => clearTimeout(timeout)
  }, [evidence.isCurrent, playing, state.replay, state.events.length])
  const rows = events.filter(event => {
    if (mode === 'Logs') return event.stage !== 'Investigation' || event.status === 'unavailable' || event.status === 'cancelled'
    if (mode === 'Metrics') return ['DNS', 'Web'].includes(event.stage) && event.status !== 'started'
    return true
  })
  const ordered = mode === 'Timeline' ? rows : rows.slice().reverse()
  const empty = evidence.error ?? (evidence.loading ? 'Loading saved events.' : ({
    Events: 'Investigation activity will appear here.',
    Logs: 'No collector log entries yet.',
    Metrics: 'DNS and HTTP measurements will appear here.',
    Timeline: 'No recorded timeline events yet.',
  }[mode] ?? 'No entries.'))
  return <><div className="activity-nav">
    {['Events','Logs','Metrics','Timeline'].map(t => <button key={t} onClick={() => {
      setMode(t)
      if (t !== 'Timeline' && evidence.isCurrent) { setPlaying(false); update({ replay: null }) }
    }} className={t === mode ? 'chosen' : ''}>{t}</button>)}
    {mode === 'Timeline' && evidence.isCurrent && <>
      <button className="icon-button" aria-label="Replay" disabled={!!state.active || !state.events.length} onClick={() => { update({ replay: 0, result: null }); setPlaying(true) }}><RotateCcw size={14}/></button>
      {state.replay !== null && <><button className="icon-button" aria-label={playing ? 'Pause' : 'Resume'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={14}/> : <Play size={14}/>}</button><button className="icon-button" aria-label="Exit replay" onClick={() => { update({ replay: null }); setPlaying(false) }}><X size={14}/></button></>}
    </>}
  </div>
  <div className="activity-grid">
  <section className="activity-card activity-measurements"><h2><Activity size={15}/> Measurements</h2><dl>
    <div><dt><button disabled={!observed.dns} onClick={() => observed.dns && inspect({ title: 'DNS', data: { status: observed.dns.status, at: observed.dns.at, ...observed.dns.data } })}>DNS addresses</button></dt><dd>{observed.dns ? observed.addresses.length : '-'}</dd></div>
    <div><dt><button disabled={!observed.response} onClick={() => observed.response && inspect({ title: 'HTTP response', data: observed.response })}>HTTP headers</button></dt><dd>{observed.response ? observed.response.header_ms + ' ms' : '-'}</dd></div>
    <div><dt>HTTP response</dt><dd>{observed.response?.status ?? '-'}</dd></div>
  </dl></section>
  <section className="activity-card trace-card"><h2><Layers3 size={15}/> Investigation activity</h2>
  <div className="event-list">{ordered.map(e => <button key={e.sequence} onClick={() => inspect({ title: e.stage, data: { status: e.status, at: e.at, ...e.data } })}>
    <time>{time(e.at)}</time><i className={e.status}/><strong>{e.stage}</strong><span>{e.status}</span><span>{e.data?.message ?? (mode === 'Logs' ? e.stage + ' ' + e.status : '')}</span>
  </button>)}{!ordered.length && <p>{empty}</p>}</div></section>
  <section className="activity-card activity-coverage"><h2><ShieldCheck size={15}/> Collector status</h2>
    <div className="collector-status">{coverage.map(item => <button key={item.stage} disabled={item.state === 'pending'} onClick={() => {
      const event = events.findLast(e => e.stage === item.stage)
      if (event) inspect({ title: item.stage, data: { status: event.status, at: event.at, ...event.data } })
    }}><i className={item.state}/><span>{item.stage}</span><small>{item.state}</small></button>)}</div>
  </section></div></>
}


import { useEvidenceRun } from './useEvidenceRun'
import { useEffect, useState } from 'react'
import { visible } from '../../services/workspace.service'
import { time } from '../../../modules/core-types/model'
import { update, useWorkspace } from '../../stores/workspace'
export function ActivityPanel() {
  const state = useWorkspace()
  const evidence = useEvidenceRun()
  const events = evidence.isCurrent ? visible(state) : evidence.events
  const [mode, setMode] = useState('Events')
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!evidence.isCurrent || !playing || state.replay === null || state.replay >= state.events.length) return
    const timeout = setTimeout(() => update({ replay: (state.replay ?? 0) + 1 }), 330)
    return () => clearTimeout(timeout)
  }, [evidence.isCurrent, playing, state.replay, state.events.length])
  return <><div className="activity-nav">
    {['Events','Logs','Metrics','Timeline'].map(t => <button key={t} onClick={() => setMode(t)} className={t === mode ? 'chosen' : ''}>{t}</button>)}
    {mode === 'Timeline' && evidence.isCurrent && <>
      <button disabled={!!state.active || !state.events.length} onClick={() => { update({ replay: 0, result: null }); setPlaying(true) }}>Replay</button>
      {state.replay !== null && <><button onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Resume'}</button><button onClick={() => { update({ replay: null }); setPlaying(false) }}>Exit replay</button></>}
    </>}
  </div>
  <div className="event-list">{(mode === 'Logs' ? events.filter(e => e.status === 'unavailable') : mode === 'Metrics' ? events.filter(e => e.stage === 'DNS' || e.stage === 'Web').filter(e => e.status === 'completed') : events.slice().reverse()).map(e => <button key={e.sequence} onClick={() => update({ result: { title: e.stage, data: { status: e.status, at: e.at, ...e.data } } })}>
    <time>{time(e.at)}</time><i className={e.status}/><strong>{e.stage}</strong><span>{e.status}</span><span>{e.data?.message ?? ''}</span>
  </button>)}{!events.length && <p>Investigation activity will appear here.</p>}</div></>
}


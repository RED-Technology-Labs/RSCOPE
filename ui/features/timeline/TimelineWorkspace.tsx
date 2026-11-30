import { Crosshair, Pause, Play, RotateCcw, Waypoints } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { projectTimeline, stageAt } from '../../../modules/timeline-engine/timeline'
import { TimelineScene } from '../../scene3d/TimelineScene'
import { useEvidenceRun } from '../investigation/useEvidenceRun'
import { update } from '../../stores/workspace'

export function TimelineWorkspace() {
  const { events, loading, error } = useEvidenceRun()
  const { rows, length } = useMemo(() => projectTimeline(events), [events])
  const [cursor, setCursor] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [selected, setSelected] = useState<number>()
  const [focus, setFocus] = useState(0)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const elapsed = Math.min(cursor ?? length, length)
  useEffect(() => {
    if (!playing) return
    let frame = 0
    let previous = performance.now()
    function animate(now: number) {
      const delta = (now - previous) * speed
      previous = now
      setCursor(value => Math.min(length, (value ?? 0) + delta))
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [playing, length, speed])
  useEffect(() => { if (playing && elapsed >= length) setPlaying(false) }, [playing, elapsed, length])
  const selectedRow = rows.find(row => row.id === selected)
  const selectedStatus = selectedRow ? stageAt(selectedRow, elapsed) : undefined
  const selectedEnded = selectedRow ? elapsed >= selectedRow.end : false
  useEffect(() => {
    if (!selectedRow) return
    update({ result: { title: selectedRow.stage, data: {
      status: selectedStatus,
      started: selectedStatus === 'pending' ? null : selectedRow.started.at,
      ended: selectedEnded && selectedRow.duration !== null ? selectedRow.last.at : null,
      duration_ms: selectedEnded ? selectedRow.duration : null,
      relationship: selectedRow.parent !== undefined ? 'Child of investigation run' : null,
      evidence: selectedStatus === 'pending' ? null : selectedEnded ? selectedRow.last.data : selectedRow.started.data,
    } } })
  }, [selectedRow, selectedStatus, selectedEnded])
  return <section className="scene infrastructure timeline-scene">
    <div className="scene-title"><Waypoints size={16}/> 3D Timeline</div>
    <div className="view-tools">
      <button aria-label={playing ? 'Pause 3D timeline' : 'Play 3D timeline'} disabled={!length} onClick={() => {
        if (!playing && elapsed >= length) setCursor(0)
        setPlaying(!playing)
      }}>{playing ? <Pause/> : <Play/>}</button>
      <button aria-label="Replay 3D timeline" disabled={!length} onClick={() => { setCursor(0); setPlaying(true) }}><RotateCcw/></button>
      <button aria-label="Focus timeline stage" disabled={selected === undefined} onClick={() => setFocus(focus + 1)}><Crosshair/></button>
    </div>
    {rows.length ? <TimelineScene rows={rows} length={length} elapsed={elapsed} select={row => setSelected(row.id)} selected={selected} focus={focus} reduced={reduced}/> :
      <div className="scene-error">{error ?? (loading ? 'Loading recorded events' : 'Open a domain investigation to see its timeline.')}</div>}
    <div className="topology-nodes" aria-label="Timeline stages">{rows.filter(row => elapsed >= row.start).map(row => <button key={row.id} aria-pressed={selected === row.id} onClick={() => setSelected(row.id)}>{row.stage}</button>)}</div>
    <div className="timeline-transport">
      <output>{(elapsed / 1000).toFixed(2)} s</output>
      <input type="range" min={0} max={length || 1} value={elapsed} disabled={!length} aria-label="Timeline position" onChange={e => { setPlaying(false); setCursor(Number(e.target.value)) }}/>
      <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>{[.5,1,2,4].map(value => <option key={value} value={value}>{value}x</option>)}</select>
    </div>
  </section>
}

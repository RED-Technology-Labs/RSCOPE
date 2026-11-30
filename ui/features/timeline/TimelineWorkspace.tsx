import { Box, ChartGantt, Crosshair, Pause, Play, RotateCcw, Waypoints } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { projectTimeline, stageAt } from '../../../modules/timeline-engine/timeline'
import { TimelineScene } from '../../scene3d/TimelineScene'
import { useEvidenceRun } from '../investigation/useEvidenceRun'
import { useInvestigationSnapshot } from '../investigation/useInvestigationSnapshot'
import { update } from '../../stores/workspace'

export function TimelineWorkspace() {
  const { resource, events, loading, error } = useEvidenceRun()
  const snapshot = useInvestigationSnapshot(resource, events.at(-1)?.sequence ?? 0)?.snapshot
  const { rows, length } = useMemo(() => projectTimeline(events), [events])
  const [dimension, setDimension] = useState<2 | 3>(2)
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
    const ids = selectedEnded ? snapshot?.events.find(event => event.sequence === selectedRow.last.sequence)?.observation_ids : undefined
    const support = new Set(ids)
    const entities = new Set(snapshot?.observations.filter(observation => support.has(observation.id)).map(observation => observation.entity_id))
    update({ result: { title: selectedRow.stage, data: {
      status: selectedStatus,
      started: selectedStatus === 'pending' ? null : selectedRow.started.at,
      ended: selectedEnded && selectedRow.duration !== null ? selectedRow.last.at : null,
      duration_ms: selectedEnded ? selectedRow.duration : null,
      relationship: selectedRow.parent !== undefined ? 'Child of investigation run' : null,
      evidence: selectedStatus === 'pending' ? null : selectedEnded ? selectedRow.last.data : selectedRow.started.data,
      canonical_entities: snapshot?.entities.filter(entity => entities.has(entity.id)) ?? [],
    } } })
  }, [selectedRow, selectedStatus, selectedEnded, snapshot])
  function select(id: number) { setSelected(id); update({ inspectorOpen: true }) }
  return <section className="scene infrastructure timeline-scene">
    <div className="scene-title"><Waypoints size={16}/> {dimension}D Timeline</div>
    <div className="view-tools">
      <button aria-label={dimension === 2 ? 'Show 3D timeline' : 'Show 2D timeline'} onClick={() => setDimension(dimension === 2 ? 3 : 2)}>{dimension === 2 ? <Box/> : <ChartGantt/>}</button>
      <button aria-label={playing ? 'Pause timeline' : 'Play timeline'} disabled={!length} onClick={() => {
        if (!playing && elapsed >= length) setCursor(0)
        setPlaying(!playing)
      }}>{playing ? <Pause/> : <Play/>}</button>
      <button aria-label="Replay timeline" disabled={!length} onClick={() => { setCursor(0); setPlaying(true) }}><RotateCcw/></button>
      {dimension === 3 && <button aria-label="Focus timeline stage" disabled={selected === undefined} onClick={() => setFocus(focus + 1)}><Crosshair/></button>}
    </div>
    {rows.length ? (dimension === 3 ? <TimelineScene rows={rows} length={length} elapsed={elapsed} select={row => select(row.id)} selected={selected} focus={focus} reduced={reduced}/> :
      <div className="timeline-lanes">
        <div className="timeline-scale"><span>Stage</span><span>0 s</span><span>{(length / 1000).toFixed(2)} s</span></div>
        {rows.map(row => {
          const status = stageAt(row, elapsed)
          const left = row.start / Math.max(1, length) * 100
          const width = (Math.min(row.end, elapsed) - row.start) / Math.max(1, length) * 100
          return <button key={row.id} className="timeline-row" aria-pressed={row.id === selected} onClick={() => select(row.id)}>
            <span>{row.stage}</span><span className="timeline-track">
              <span className={'timeline-bar ' + status} style={{ left: 'min(' + left + '%, calc(100% - 4px))', width: Math.max(0, width) + '%' }}/>
              <span className="timeline-playhead" style={{ left: (elapsed / Math.max(1, length) * 100) + '%' }}/>
            </span><span className="timeline-state">{status}{row.duration !== null && elapsed >= row.end && <small>{row.duration} ms</small>}</span>
          </button>
        })}
      </div>) :
      <div className="scene-error">{error ?? (loading ? 'Loading recorded events' : 'Open a domain investigation to see its timeline.')}</div>}
    {dimension === 3 && <div className="topology-nodes" aria-label="Timeline stages">{rows.filter(row => elapsed >= row.start).map(row => <button key={row.id} aria-pressed={selected === row.id} onClick={() => select(row.id)}>{row.stage}</button>)}</div>}
    <div className="timeline-transport">
      <output>{(elapsed / 1000).toFixed(2)} s</output>
      <input type="range" min={0} max={length || 1} value={elapsed} disabled={!length} aria-label="Timeline position" onChange={e => { setPlaying(false); setCursor(Number(e.target.value)) }}/>
      <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>{[.5,1,2,4].map(value => <option key={value} value={value}>{value}x</option>)}</select>
    </div>
  </section>
}

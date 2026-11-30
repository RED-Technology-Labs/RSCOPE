import { Globe2, Pause, Play, Crosshair, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Globe } from './Globe'
import { locationPoint } from '../../modules/globe-engine/location'
import { investigationEvidence } from '../../modules/domain-investigation/evidence'
import type { Point } from '../../modules/core-types/model'
import { update, useWorkspace } from '../stores/workspace'
export function Scene() {
  const { local, events, replay } = useWorkspace()
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [reset, setReset] = useState(0)
  const [focus, setFocus] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const points = useMemo(() => {
    const { addresses } = investigationEvidence(replay === null ? events : events.slice(0, replay))
    return [...(local ? [local] : []), ...addresses.flatMap(address => {
      const point = locationPoint(address.ip, address.hosting?.geo)
      return point ? [{ ...point, data: address }] : []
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


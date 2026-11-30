import { useEvidenceRun } from '../features/investigation/useEvidenceRun'
import { Globe2, Pause, Play, Crosshair, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Globe } from './Globe'
import { locationPoint } from '../../modules/globe-engine/location'
import { investigationEvidence } from '../../modules/domain-investigation/evidence'
import type { Point } from '../../modules/core-types/model'
import { addressEntityId } from '../../modules/core-types/entity-identity'
import { inspect, useWorkspace } from '../stores/workspace'
export function Scene() {
  const { local, replay, cameraReset } = useWorkspace()
  const { resource, events, isCurrent } = useEvidenceRun()
  const cursor = isCurrent ? replay : null
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [reset, setReset] = useState(0)
  const [focus, setFocus] = useState(0)
  const selection = useWorkspace(state => state.result?.data)
  const selectedId = selection?.investigation_id === resource ? selection?.entity_id : undefined
  const points = useMemo(() => {
    const { addresses } = investigationEvidence(cursor === null ? events : events.slice(0, cursor))
    return [...(local ? [local] : []), ...addresses.flatMap(address => {
      const point = locationPoint(addressEntityId(address.ip), address.hosting?.geo)
      return point ? [{ ...point, title: address.ip, data: { ...address, entity_id: point.id, investigation_id: resource } }] : []
    })] as Point[]
  }, [local, events, cursor, resource])
  const selected = points.find(p => p.id === selectedId)
  return <section className="scene">
    <div className="scene-title"><Globe2 size={16}/><span>Infrastructure globe</span></div>
    <div className="view-tools">
      <button aria-label={paused ? 'Resume rotation' : 'Pause rotation'} onClick={() => setPaused(!paused)}>{paused ? <Play/> : <Pause/>}</button>
      <button aria-label="Focus selected marker" disabled={!selected} onClick={() => setFocus(focus + 1)}><Crosshair/></button>
      <button aria-label="Reset camera" onClick={() => setReset(reset + 1)}><RotateCcw/></button>
    </div>
    <Globe points={points} selected={selected} onSelect={p => inspect({ title: p.title, data: p.data })} paused={paused} reset={reset + cameraReset} focus={focus}/>
    <div className="scene-foot"><span><i className={local ? 'ok' : ''}/>{local ? 'Approximate public location' : 'Public location unavailable'}</span><span>{points.some(p => !p.local) ? 'GeoIP relationships (approximate)' : 'Drag to orbit | Scroll to zoom | Right-drag to pan'}</span></div>
  </section>
}


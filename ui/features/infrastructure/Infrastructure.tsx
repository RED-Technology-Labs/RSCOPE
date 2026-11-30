import { Crosshair, Network, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useEvidenceRun } from '../investigation/useEvidenceRun'
import { IsometricScene } from '../../scene3d/IsometricScene'
import { infrastructureGraph, type InfrastructureNode } from '../../../modules/infrastructure-engine/graph'
import { update } from '../../stores/workspace'

export function Infrastructure() {
  const { events, error, loading } = useEvidenceRun()
  const graph = useMemo(() => infrastructureGraph(events), [events])
  const [selected, setSelected] = useState('')
  const [focus, setFocus] = useState(0)
  const [reset, setReset] = useState(0)
  function select(node: InfrastructureNode) {
    setSelected(node.id)
    update({ result: { title: node.title, data: { type: node.kind, ...node.evidence, relationships: graph.edges.filter(e => e.from === node.id || e.to === node.id) } } })
  }
  return <section className="scene infrastructure">
    <div className="scene-title"><Network size={16}/> Logical infrastructure</div>
    <div className="view-tools">
      <button aria-label="Focus infrastructure object" disabled={!selected} onClick={() => setFocus(focus + 1)}><Crosshair/></button>
      <button aria-label="Reset infrastructure camera" onClick={() => setReset(reset + 1)}><RotateCcw/></button>
    </div>
    {graph.nodes.length ? <IsometricScene {...graph} select={select} selected={selected} focus={focus} reset={reset}/> :
      <div className="scene-error">{error ?? (loading ? 'Loading saved investigation' : 'Open a domain investigation to view its infrastructure.')}</div>}
    <div className="topology-nodes" aria-label="Infrastructure objects">{graph.nodes.map(node => <button key={node.id} aria-pressed={selected === node.id} onClick={() => select(node)}>{node.title}</button>)}</div>
    <div className="scene-foot"><span>Logical evidence</span><span>Drag to orbit | Scroll to zoom | Right-drag to pan</span></div>
  </section>
}

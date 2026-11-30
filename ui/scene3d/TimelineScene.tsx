import { Canvas, useFrame } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import { useMemo, useRef, type RefObject } from 'react'
import { OrthographicCamera, Vector3, type Group, type Mesh } from 'three'
import { SceneBoundary } from './Globe'
import { stageAt, type TimelineStage } from '../../modules/timeline-engine/timeline'
import type { Event } from '../../modules/core-types/model'

type Props = { rows: TimelineStage<Event>[]; length: number; elapsed: number; selected?: number; focus: number; reduced: boolean; select: (row: TimelineStage<Event>) => void }
const initial = new Vector3(12, 13, 15)
const empty: [number, number, number] = [0, 0, 0]
function coordinates(row: TimelineStage<Event>, length: number): [number, number, number] {
  return [-5 + 9 * row.start / Math.max(1, length), 0, (row.lane - 3) * 1.22]
}
function visualColor(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim()
}
function Stage({ row, length, elapsed, reduced, selected, select, parent }: Omit<Props, 'rows' | 'focus' | 'selected'> & { row: TimelineStage<Event>; selected: boolean; parent?: TimelineStage<Event> }) {
  const presentation = useRef<Group>(null)
  const particle = useRef<Mesh>(null)
  const position = coordinates(row, length)
  const anchor = parent ? coordinates(parent, length) : position
  const dx = anchor[0] - position[0]
  const dz = anchor[2] - position[2]
  const width = Math.max(.58, (row.end - row.start) / Math.max(1, length) * 9)
  const progress = Math.max(0, Math.min(1, (elapsed - row.start) / Math.max(1, row.end - row.start)))
  const status = stageAt(row, elapsed)
  const tone = visualColor(status === 'completed' ? 'status-success' : ['cancelled', 'unavailable', 'failed'].includes(status) ? 'status-danger' : status === 'running' ? 'status-warning' : 'border-highlight')
  useFrame(() => {
    if (presentation.current) presentation.current.scale.y = reduced ? 1 : .22 + .78 * Math.min(1, (elapsed - row.start) / 180)
    if (particle.current) particle.current.position.x = progress * width
  })
  function inspect(event: { stopPropagation: () => void }) { event.stopPropagation(); select(row) }
  return <group position={position}>
    {parent && <Line points={[[dx,.1,dz],[dx - .35,.1,dz],[dx - .35,.1,0],[0,.1,0]]} color={visualColor('accent')} lineWidth={selected ? 2 : 1} transparent opacity={selected ? .65 : status === 'running' ? .22 + progress * .24 : .2}/>}
    <group ref={presentation}>
      <mesh position={[width / 2,.13,0]} onClick={inspect}><boxGeometry args={[width,.24,.84]}/><meshStandardMaterial color={visualColor(selected ? 'globe-land' : 'globe-ocean')} roughness={.61} metalness={.35}/></mesh>
      <mesh position={[width / 2,.258,.36]} onClick={inspect}><boxGeometry args={[width,.032,.075]}/><meshStandardMaterial color={tone} roughness={.7}/></mesh>
      {status === 'running' && !reduced && <mesh ref={particle} position={[0,.39,0]}><sphereGeometry args={[.085,12,10]}/><meshBasicMaterial color={tone}/></mesh>}
    </group>
  </group>
}
function TimelineWorld({ labels, ...props }: Props & { labels: RefObject<HTMLDivElement | null> }) {
  const controls = useRef<import('three-stdlib').OrbitControls>(null)
  const lastFocus = useRef(0)
  const projected = useMemo(() => new Vector3(), [])
  useFrame(({ camera, size }) => {
    if (!controls.current) return
    if (props.focus !== lastFocus.current) {
      const selected = props.rows.find(row => row.id === props.selected)
      const target = new Vector3(...(selected ? coordinates(selected, props.length) : empty))
      camera.position.copy(target).add(initial)
      controls.current.target.copy(target)
      lastFocus.current = props.focus
    }
    camera.updateMatrixWorld()
    props.rows.forEach((row, index) => {
      const label = labels.current?.children[index] as HTMLElement | undefined
      if (!label) return
      const [x,,z] = coordinates(row, props.length)
      projected.set(x, .55, z).project(camera)
      label.hidden = props.elapsed < row.start || Math.abs(projected.x) > .98 || Math.abs(projected.y) > .9
      label.style.transform = 'translate(' + (projected.x + 1) * size.width / 2 + 'px,' + (1 - projected.y) * size.height / 2 + 'px) translate(-50%,-100%)'
    })
  })
  return <>
    <hemisphereLight intensity={1.2}/>
    <directionalLight position={[8,9,4]} intensity={1.7}/>
    <gridHelper args={[42,42,visualColor('border-default'),visualColor('border-subtle')]} material-transparent material-opacity={.28}/>
    {props.rows.filter(row => props.elapsed >= row.start).map(row => <Stage key={row.id} row={row} parent={props.rows.find(parent => parent.id === row.parent)} length={props.length} elapsed={props.elapsed} reduced={props.reduced} selected={row.id === props.selected} select={props.select}/>)}
    <OrbitControls ref={controls} makeDefault enableDamping minZoom={22} maxZoom={125} maxPolarAngle={1.46}/>
  </>
}
export function TimelineScene(props: Props) {
  const labels = useRef<HTMLDivElement>(null)
  const camera = useMemo(() => {
    const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 110)
    camera.zoom = 48
    camera.position.copy(initial)
    camera.lookAt(0, 0, 0)
    return camera
  }, [])
  return <SceneBoundary>
    <Canvas camera={camera} dpr={[1,1.5]} fallback={<div className="scene-error">WebGL is unavailable.</div>}><TimelineWorld labels={labels} {...props}/></Canvas>
    <div ref={labels} className="device-labels" aria-hidden="true">{props.rows.map(row => <span key={row.id} className="device-label" hidden>{row.stage}</span>)}</div>
  </SceneBoundary>
}

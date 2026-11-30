import { Canvas, useFrame } from '@react-three/fiber'
import { Html, Line, OrbitControls } from '@react-three/drei'
import { useMemo, useRef } from 'react'
import { Vector3 } from 'three'
import { SceneBoundary } from './Globe'
import { globeColor } from './geography'
import type { InfrastructureEdge, InfrastructureNode } from '../features/infrastructure/graph'

type Props = { nodes: InfrastructureNode[]; edges: InfrastructureEdge[]; selected: string; select: (node: InfrastructureNode) => void; focus: number; reset: number }
const initial = new Vector3(11, 11, 13)

function Device({ node, selected, select }: { node: InfrastructureNode; selected: boolean; select: () => void }) {
  const light = globeColor(selected ? 'highlight' : 'land')
  const dark = globeColor('ocean')
  const cylinder = ['database','storage','cache'].includes(node.kind)
  const layers = node.kind === 'resolver' || node.kind === 'server' ? 3 : node.kind === 'web' || node.kind === 'address' ? 2 : 1
  return <group position={node.position} onClick={e => { e.stopPropagation(); select() }}>
    <mesh position={[0, .08, 0]} receiveShadow castShadow>
      <boxGeometry args={[1.48, .16, 1.28]}/><meshStandardMaterial color={selected ? light : dark} roughness={.72} metalness={.48}/>
    </mesh>
    {node.kind === 'domain' ? <mesh position={[0,.67,0]} castShadow>
      <icosahedronGeometry args={[.49, 3]}/><meshStandardMaterial color={light} roughness={.43} metalness={.52}/>
    </mesh> : Array.from({ length: layers }, (_, i) => <mesh key={i} position={[0,.32 + i*.24,0]} castShadow>
      {cylinder ? <cylinderGeometry args={[.46,.46,.22,24]}/> : <boxGeometry args={[1.12,.2,.92]}/>}
      <meshStandardMaterial color={light} roughness={.62} metalness={.42}/>
    </mesh>)}
    <Html position={[0,1.2,0]} center distanceFactor={12} zIndexRange={[3, 1]} style={{ pointerEvents: 'none' }}>
      <span className={'device-label' + (selected ? ' selected' : '')}>{node.title}</span>
    </Html>
  </group>
}

function Topology({ nodes, edges, selected, select, focus, reset }: Props) {
  const controls = useRef<import('three-stdlib').OrbitControls>(null)
  const last = useRef({ focus: 0, reset: 0 })
  const target = useRef<Vector3 | null>(null)
  const position = useRef<Vector3 | null>(null)
  const byId = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes])
  useFrame(({ camera }, delta) => {
    if (!controls.current) return
    if (reset !== last.current.reset) {
      target.current = new Vector3()
      position.current = initial.clone()
    } else if (focus !== last.current.focus) {
      const node = byId.get(selected)
      if (node) {
        target.current = new Vector3(...node.position)
        position.current = target.current.clone().add(new Vector3(5,5,5))
      }
    }
    last.current = { focus, reset }
    if (target.current && position.current) {
      const step = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-delta * 10)
      controls.current.target.lerp(target.current, step)
      camera.position.lerp(position.current, step)
      if (camera.position.distanceTo(position.current) < .04) {
        position.current = null
        target.current = null
      }
    }
  })
  return <>
    <hemisphereLight intensity={2} groundColor={globeColor('ocean')}/>
    <directionalLight castShadow position={[-6,9,5]} intensity={2.5} shadow-mapSize={[1024,1024]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12}/>
    <mesh receiveShadow rotation={[-Math.PI / 2,0,0]} position={[0,-.025,0]}><planeGeometry args={[90,90]}/><meshStandardMaterial color={globeColor('ocean')} roughness={.95}/></mesh>
    <gridHelper args={[42,42,globeColor('land'),globeColor('ocean')]} />
    {edges.map(edge => {
      const a = byId.get(edge.from)?.position
      const b = byId.get(edge.to)?.position
      if (!a || !b) return null
      const lit = selected === edge.from || selected === edge.to
      return <Line key={edge.from + edge.to} points={[[a[0],.16,a[2]], [a[0],.16,(a[2]+b[2])/2], [b[0],.16,(a[2]+b[2])/2], [b[0],.16,b[2]]]} color={globeColor(lit ? 'highlight' : 'land')} lineWidth={lit ? 2 : 1} dashed={edge.relation.startsWith('Indicative')}/>
    })}
    {nodes.map(node => <Device key={node.id} node={node} selected={node.id === selected} select={() => select(node)}/>)}
    <OrbitControls ref={controls} makeDefault enableDamping minZoom={25} maxZoom={160} maxPolarAngle={Math.PI / 2.15}/>
  </>
}

export function IsometricScene(props: Props) {
  return <SceneBoundary><Canvas orthographic shadows dpr={[1, 1.5]} camera={{ position: initial.toArray(), zoom: 52, near: .1, far: 100 }} fallback={<div className="scene-error">WebGL is unavailable.</div>}>
    <Topology {...props}/>
  </Canvas></SceneBoundary>
}

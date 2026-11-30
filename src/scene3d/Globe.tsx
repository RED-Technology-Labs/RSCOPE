import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { cartesian, geography, globeColor } from './geography'
import { GeographicDetail } from './GeographicDetail'
import type { Point } from '../model'

function Connection({ from, to, animate }: { from: Point; to: Point; animate: boolean }) {
  const particle = useRef<THREE.Mesh>(null)
  const curve = useMemo(() => {
    const a = cartesian(from.latitude, from.longitude, 1)
    const b = cartesian(to.latitude, to.longitude, 1)
    const turn = new THREE.Quaternion().setFromUnitVectors(a, b)
    const identity = new THREE.Quaternion()
    const height = .12 + a.distanceTo(b) * .42
    return (t: number) => a.clone().applyQuaternion(identity.clone().slerp(turn, t)).multiplyScalar(2.1 + height * Math.sin(Math.PI * t))
  }, [from, to])


  const segments = useMemo(() => new Float32Array(Array.from({ length: 48 }, (_, i) => [...curve(i / 48).toArray(), ...curve((i + 1) / 48).toArray()]).flat()), [curve])
  useFrame(({ clock }) => particle.current?.position.copy(curve(animate ? (clock.elapsedTime * .38) % 1 : .5)))
  return <>
    <lineSegments>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[segments, 3]} /></bufferGeometry>
      <lineBasicMaterial color={globeColor('highlight')} transparent opacity={.62} />
    </lineSegments>
    <mesh ref={particle}><sphereGeometry args={[.025, 10, 10]} /><meshBasicMaterial color={globeColor('highlight')} /></mesh>
  </>
}

const initial = new THREE.Vector3(5.37, 1.26, -2.36)
function World({ points, selected, onSelect, paused, reset, focus }: { points: Point[]; selected?: Point; onSelect: (p: Point) => void; paused: boolean; reset: number; focus: number }) {
  const { camera, gl } = useThree()
  const texture = useMemo(() => geography(gl.capabilities.getMaxAnisotropy()), [gl])
  useEffect(() => () => texture.dispose(), [texture])
  const world = useRef<THREE.Group>(null)
  const controls = useRef<import('three-stdlib').OrbitControls>(null)
  const target = useRef<THREE.Vector3 | null>(null)
  const local = points.find(p => p.local)
  useEffect(() => { target.current = initial.clone() }, [reset])
  useEffect(() => {
    if (!focus || !selected || !world.current) return
    target.current = world.current.localToWorld(cartesian(selected.latitude, selected.longitude, 5.6))
  }, [focus, selected])
  useFrame((_, delta) => {
    if (world.current && !paused && !points.some(p => !p.local) && !target.current) world.current.rotation.y += delta * .085
    if (target.current && controls.current) {
      const factor = 1 - Math.exp(-delta * 8)
      camera.position.lerp(target.current, factor)
      controls.current.target.lerp(new THREE.Vector3(), factor)
      if (camera.position.distanceTo(target.current) < .015) target.current = null
    }
  })
  return <>
    <hemisphereLight intensity={1.35} groundColor={globeColor('ocean')} />
    <directionalLight position={[8, 7, 3]} intensity={2.05} />
    <directionalLight position={[2, 2, -8]} intensity={.65} />
    <group ref={world}>
      <mesh>
        <sphereGeometry args={[2.1, 144, 96]} />
        <meshPhysicalMaterial map={texture} bumpMap={texture} bumpScale={.021} roughness={.68} metalness={.26} clearcoat={.15} clearcoatRoughness={.76} />
      </mesh>
      <GeographicDetail world={world}/>
      {local && points.filter(p => !p.local).map(p => <Connection key={p.id} from={local} to={p} animate={!paused} />)}
      {points.map(p => <mesh key={p.id} position={cartesian(p.latitude, p.longitude, 2.115)} onClick={e => { e.stopPropagation(); onSelect(p) }}>
        <sphereGeometry args={[p.id === selected?.id ? .078 : .052, 14, 12]} />
        <meshBasicMaterial color={globeColor(p.local ? 'land' : 'highlight')} />
      </mesh>)}
    </group>
    <OrbitControls ref={controls} makeDefault enableDamping minDistance={2.75} maxDistance={18} />
  </>
}

export class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <div className="scene-error">WebGL is unavailable. Investigation results remain accessible.</div> : this.props.children }
}

export function Globe(props: Parameters<typeof World>[0]) {
  return <SceneBoundary><Canvas camera={{ position: initial.toArray(), fov: 48 }} dpr={[1, 1.75]} gl={{ antialias: true }} fallback={<div className="scene-error">WebGL is unavailable.</div>}>
    <World {...props} />
  </Canvas></SceneBoundary>
}

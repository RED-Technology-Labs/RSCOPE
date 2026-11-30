import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Component, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { cartesian, geography, globeColor } from '../../modules/globe-engine/geography'
import { GeographicDetail } from './GeographicDetail'
import type { Point } from '../../modules/core-types/model'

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

const initial = new THREE.Vector3(4.36, 3.65, -1.64)
const cameraOptions = { position: initial.toArray(), fov: 48 }
type GlobeProps = { points: Point[]; selected?: Point; onSelect: (p: Point) => void; paused: boolean; reset: number; focus: number }
function World({ points, selected, onSelect, paused, reset, focus, overlay }: GlobeProps & { overlay: RefObject<HTMLDivElement | null> }) {
  const { camera, gl } = useThree()
  const texture = useMemo(() => geography(gl.capabilities.getMaxAnisotropy()), [gl])
  useEffect(() => () => texture.dispose(), [texture])
  const world = useRef<THREE.Group>(null)
  const controls = useRef<import('three-stdlib').OrbitControls>(null)
  const target = useRef<THREE.Vector3 | null>(null)
  const local = points.find(p => p.local)
  const resetOrientation = useRef(false)
  useEffect(() => {
    target.current = initial.clone()
    resetOrientation.current = true
  }, [reset])
  useEffect(() => {
    if (!focus || !selected || !world.current) return
    resetOrientation.current = false
    target.current = world.current.localToWorld(cartesian(selected.latitude, selected.longitude, 5.6))
  }, [focus, selected])
  useFrame((_, delta) => {
    if (world.current && !paused && !points.some(p => !p.local) && !target.current) world.current.rotation.y += delta * .085
    if (target.current && controls.current) {
      const factor = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-delta * 8)
      camera.position.lerp(target.current, factor)
      controls.current.target.lerp(new THREE.Vector3(), factor)
      const rotation = world.current?.rotation
      if (rotation && resetOrientation.current) {
        const shortest = THREE.MathUtils.euclideanModulo(rotation.y + Math.PI, Math.PI * 2) - Math.PI
        rotation.y = shortest * (1 - factor)
      }
      if (camera.position.distanceTo(target.current) < .015 && controls.current.target.length() < .015 &&
          (!resetOrientation.current || !rotation || Math.abs(rotation.y) < .015)) {
        camera.position.copy(target.current)
        controls.current.target.set(0, 0, 0)
        if (rotation && resetOrientation.current) rotation.y = 0
        target.current = null
      }
    }
  })
  return <>
    <hemisphereLight intensity={.85} groundColor={globeColor('ocean')} />
    <directionalLight position={[8, 6, 5]} intensity={2.8} />
    <directionalLight position={[2, 2, -8]} intensity={.75} />
    <group ref={world}>
      <mesh>
        <sphereGeometry args={[2.1, 144, 96]} />
        <meshPhysicalMaterial map={texture} bumpMap={texture} bumpScale={.045} roughness={.55} metalness={.26} clearcoat={.15} clearcoatRoughness={.76} />
      </mesh>
      <GeographicDetail world={world} overlay={overlay}/>
      {local && points.filter(p => !p.local).map(p => <Connection key={p.id} from={local} to={p} animate={!paused} />)}
      {points.map(p => <mesh key={p.id} position={cartesian(p.latitude, p.longitude, 2.115)} onClick={e => { e.stopPropagation(); onSelect(p) }}>
        <sphereGeometry args={[p.id === selected?.id ? .078 : .052, 14, 12]} />
        <meshBasicMaterial color={globeColor(p.local ? 'land' : 'highlight')} />
      </mesh>)}
    </group>
    <OrbitControls ref={controls} makeDefault enableDamping onStart={() => { target.current = null }} minDistance={2.75} maxDistance={18} />
  </>
}

export class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <div className="scene-error">WebGL is unavailable. Investigation results remain accessible.</div> : this.props.children }
}

export function Globe(props: GlobeProps) {
  const overlay = useRef<HTMLDivElement>(null)
  return <SceneBoundary><Canvas camera={cameraOptions} dpr={[1, 1.75]} gl={{ antialias: true }} fallback={<div className="scene-error">WebGL is unavailable.</div>}>
    <World {...props} overlay={overlay} />
  </Canvas><div className="geographic-labels" ref={overlay} aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <span key={i} hidden/>)}</div></SceneBoundary>
}

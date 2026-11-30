import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import atlas from 'world-atlas/land-110m.json'
import type { Point } from '../model'

function cartesian(lat: number, lon: number, radius = 2.1) {
  const phi = THREE.MathUtils.degToRad(lat)
  const theta = THREE.MathUtils.degToRad(lon)
  return new THREE.Vector3(radius * Math.cos(phi) * Math.cos(theta), radius * Math.sin(phi), -radius * Math.cos(phi) * Math.sin(theta))
}

function geography() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const context = canvas.getContext('2d')!
  context.fillStyle = '#373b3e'
  context.fillRect(0, 0, canvas.width, canvas.height)
  const topology = atlas as unknown as Topology<{ land: GeometryCollection }>
  const land = feature(topology, topology.objects.land)
  context.fillStyle = '#969a99'
  context.strokeStyle = '#7a8081'
  context.lineWidth = 1.3
  for (const shape of land.features) {
    const geometry = shape.geometry
    if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') continue
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    for (const polygon of polygons) {
      context.beginPath()
      for (const ring of polygon) {
        ring.forEach(([lon, lat], index) => {
          const x = ((lon + 180) / 360) * canvas.width
          const y = ((90 - lat) / 180) * canvas.height
          if (index === 0) context.moveTo(x, y)
          else context.lineTo(x, y)
        })
        context.closePath()
      }
      context.fill('evenodd')
      context.stroke()
    }
  }
  context.strokeStyle = '#a4a8aa28'
  context.lineWidth = 1
  for (let x = 0; x < canvas.width; x += canvas.width / 24) {
    context.beginPath()
    context.moveTo(x, 0)
    context.lineTo(x, canvas.height)
    context.stroke()
  }
  for (let y = canvas.height / 12; y < canvas.height; y += canvas.height / 12) {
    context.beginPath()
    context.moveTo(0, y)
    context.lineTo(canvas.width, y)
    context.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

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
      <lineBasicMaterial color="#a5afaa" transparent opacity={.62} />
    </lineSegments>
    <mesh ref={particle}><sphereGeometry args={[.025, 10, 10]} /><meshBasicMaterial color="#d7dfdb" /></mesh>
  </>
}

const initial = new THREE.Vector3(2.5, 1.35, 5.2)
function World({ points, selected, onSelect, paused, reset, focus }: { points: Point[]; selected?: Point; onSelect: (p: Point) => void; paused: boolean; reset: number; focus: number }) {
  const texture = useMemo(geography, [])
  useEffect(() => () => texture.dispose(), [texture])
  const world = useRef<THREE.Group>(null)
  const controls = useRef<import('three-stdlib').OrbitControls>(null)
  const { camera } = useThree()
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
    <ambientLight intensity={.8} />
    <directionalLight position={[-3, 5, 6]} intensity={2.6} />
    <directionalLight position={[5, 1, -4]} intensity={1.25} color="#d9dfe1" />
    <group ref={world}>
      <mesh>
        <sphereGeometry args={[2.1, 96, 64]} />
        <meshStandardMaterial map={texture} bumpMap={texture} bumpScale={.027} roughness={.77} metalness={.34} />
      </mesh>
      {local && points.filter(p => !p.local).map(p => <Connection key={p.id} from={local} to={p} animate={!paused} />)}
      {points.map(p => <mesh key={p.id} position={cartesian(p.latitude, p.longitude, 2.115)} onClick={e => { e.stopPropagation(); onSelect(p) }}>
        <sphereGeometry args={[p.id === selected?.id ? .078 : .052, 14, 12]} />
        <meshBasicMaterial color={p.local ? '#98b09e' : '#e1e5e4'} />
      </mesh>)}
    </group>
    <gridHelper args={[28, 56, '#383c3e', '#292d30']} position={[0, -2.24, 0]} />
    <OrbitControls ref={controls} makeDefault enableDamping minDistance={2.75} maxDistance={18} />
  </>
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <div className="scene-error">WebGL is unavailable. Investigation results remain accessible.</div> : this.props.children }
}

export function Globe(props: Parameters<typeof World>[0]) {
  return <SceneBoundary><Canvas camera={{ position: initial.toArray(), fov: 48 }} dpr={[1, 1.5]} fallback={<div className="scene-error">WebGL is unavailable.</div>}>
    <World {...props} />
  </Canvas></SceneBoundary>
}



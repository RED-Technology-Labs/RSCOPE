import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type RefObject } from 'react'
import { Vector3, type Group, type LineSegments } from 'three'
import { borderVertices, cartesian, globeColor } from './geography'
import places from './places.json'

export function GeographicDetail({ world }: { world: RefObject<Group | null> }) {
  const borders = useRef<LineSegments>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const next = useRef(0)
  const vertices = useMemo(borderVertices, [])
  const labels = useMemo(() => places.map(p => ({ ...p, position: cartesian(p.lat, p.lon) })), [])
  const position = useMemo(() => new Vector3(), [])
  const view = useMemo(() => new Vector3(), [])
  useFrame(({ camera, clock, size }) => {
    if (!world.current || !overlay.current || !borders.current || clock.elapsedTime < next.current) return
    next.current = clock.elapsedTime + .065
    const distance = camera.position.length()
    const lod = distance < 3.85 ? 'city' : distance < 5.25 ? 'country' : 'continent'
    overlay.current.dataset.lod = lod
    borders.current.visible = lod !== 'continent'
    const placed: { x: number; y: number; width: number }[] = []
    for (let i = 0; i < overlay.current.children.length; i++) (overlay.current.children[i] as HTMLElement).hidden = true
    if (lod === 'continent') return
    world.current.updateWorldMatrix(true, false)
    for (const label of labels) {
      const name = lod === 'country' ? label.country : label.name
      if (!name || (lod === 'country' && !label.capital)) continue
      position.copy(label.position).applyMatrix4(world.current.matrixWorld)
      view.subVectors(camera.position, position)
      if (position.dot(view) < .26) continue
      position.project(camera)
      const x = (position.x + 1) * size.width / 2
      const y = (1 - position.y) * size.height / 2
      const width = name.length * 7 + 14
      if (x < width / 2 + 12 || x > size.width - width / 2 - 12 || y < 56 || y > size.height - 34) continue
      if (placed.some(p => Math.abs(x - p.x) < (width + p.width) / 2 && Math.abs(y - p.y) < 19)) continue
      const element = overlay.current.children[placed.length] as HTMLElement
      element.textContent = name
      element.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)'
      element.hidden = false
      placed.push({ x, y, width })
      if (placed.length === 18) break
    }
  })
  return <>
    <lineSegments ref={borders} visible={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[vertices, 3]}/></bufferGeometry>
      <lineBasicMaterial color={globeColor('highlight')} transparent opacity={.22} depthWrite={false}/>
    </lineSegments>
    <Html fullscreen zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
      <div className="geographic-labels" ref={overlay} aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <span key={i} hidden/>)}</div>
    </Html>
  </>
}

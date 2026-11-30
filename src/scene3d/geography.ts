import * as THREE from 'three'
import { feature, mesh } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import atlas from 'world-atlas/countries-50m.json'

const topology = atlas as unknown as Topology<{ land: GeometryCollection; countries: GeometryCollection }>

export function cartesian(lat: number, lon: number, radius = 2.1) {
  const phi = THREE.MathUtils.degToRad(lat)
  const theta = THREE.MathUtils.degToRad(lon)
  return new THREE.Vector3(radius * Math.cos(phi) * Math.cos(theta), radius * Math.sin(phi), -radius * Math.cos(phi) * Math.sin(theta))
}

export function globeColor(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue('--globe-' + name).trim()
}

function unwrap(ring: number[][], anchor: number) {
  let prior = anchor
  const points = ring.map(([longitude, latitude]) => {
    const lon = longitude + 360 * Math.round((prior - longitude) / 360)
    prior = lon
    return [lon, latitude]
  })
  const [firstLon] = points[0]
  const [lastLon] = points[points.length - 1]
  if (Math.abs(lastLon - firstLon) > 180) {
    const north = points.reduce((sum, point) => sum + point[1], 0) > 0
    points.push([lastLon, north ? 90 : -90], [firstLon, north ? 90 : -90])
  }
  return points
}

export function geography(anisotropy: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 2048
  const context = canvas.getContext('2d')!
  context.fillStyle = globeColor('ocean')
  context.fillRect(0, 0, canvas.width, canvas.height)
  const land = feature(topology, topology.objects.land)
  context.fillStyle = new THREE.Color(globeColor('ocean')).lerp(new THREE.Color(globeColor('land')), .55).getStyle()
  for (const { geometry } of land.features) {
    if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') continue
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    for (const polygon of polygons) {
      const anchor = polygon[0][0][0]
      const rings = polygon.map(ring => unwrap(ring, anchor))
      for (const offset of [-360, 0, 360]) {
        context.beginPath()
        for (const ring of rings) {
          ring.forEach(([lon, lat], index) => {
            const x = ((lon + offset + 180) / 360) * canvas.width
            const y = ((90 - lat) / 180) * canvas.height
            if (index === 0) context.moveTo(x, y)
            else context.lineTo(x, y)
          })
          context.closePath()
        }
        context.fill('evenodd')
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = Math.min(8, anisotropy)
  texture.minFilter = THREE.LinearMipmapLinearFilter
  return texture
}

export function borderVertices() {
  const lines = mesh(topology, topology.objects.countries, (a, b) => a !== b).coordinates
  const vertices: number[] = []
  const point = ([lon, lat]: number[]) => cartesian(lat, lon, 2.102)
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) vertices.push(...point(line[i - 1]).toArray(), ...point(line[i]).toArray())
  }
  return new Float32Array(vertices)
}

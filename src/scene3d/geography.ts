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

export function geography(anisotropy: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 2048
  const context = canvas.getContext('2d')!
  context.fillStyle = globeColor('ocean')
  context.fillRect(0, 0, canvas.width, canvas.height)
  const land = feature(topology, topology.objects.land)
  context.fillStyle = globeColor('land')
  context.strokeStyle = globeColor('ocean')
  context.lineWidth = 1.2
  for (const { geometry } of land.features) {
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

import type { Payload, Point } from '../core-types/model'
export function locationPoint(id: string, result: Payload | undefined, local = false): Point | null {
  const g = result?.record
  if (!g || typeof g.latitude !== 'number' || typeof g.longitude !== 'number' || !Number.isFinite(g.latitude) || !Number.isFinite(g.longitude) || Math.abs(g.latitude) > 90 || Math.abs(g.longitude) > 180) return null
  return { id, title: local ? 'Approximate public location' : id, latitude: g.latitude, longitude: g.longitude, local, data: result }
}

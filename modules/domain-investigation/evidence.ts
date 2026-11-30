import type { Event, Payload } from '../core-types/model'

type DnsAnswer = { type: number; data: string; TTL?: number }
type DnsObservation = { source: string; at?: string; name: string; rcode?: number; answers?: DnsAnswer[] }
export type Address = { ip: string; family: 'IPv4' | 'IPv6'; observations: { source: string; at?: string; ttl?: number; name?: string }[]; hosting?: Payload }

export function investigationEvidence(events: Event[]) {
  const stage = (name: string) => events.findLast(e => e.stage === name && e.status !== 'started')
  const run = events.findLast(e => e.stage === 'Investigation')
  const domain: string | undefined = run?.data?.domain ?? events.find(e => e.stage === 'Investigation')?.data?.domain
  const dns = stage('DNS')
  const hosting = stage('Hosting')
  const web = stage('Web')
  const addresses = new Map<string, Address>()
  function address(ip: string) {
    if (!addresses.has(ip)) addresses.set(ip, { ip, family: ip.includes(':') ? 'IPv6' : 'IPv4', observations: [] })
    return addresses.get(ip)!
  }
  for (const row of (dns?.data?.observations ?? []) as DnsObservation[]) {
    if (row.rcode !== undefined && row.rcode !== 0) continue
    for (const answer of row.answers ?? []) {
      if ((answer.type !== 1 && answer.type !== 28) || typeof answer.data !== 'string') continue
      address(answer.data).observations.push({ source: row.source, at: row.at ?? dns?.at, ttl: answer.TTL, name: row.name })
    }
  }
  for (const host of (hosting?.data?.records ?? []) as Payload[]) {
    if (typeof host.ip === 'string') {
      const record = address(host.ip)
      record.hosting = host
      if (!record.observations.length) record.observations.push({ source: hosting?.data?.source ?? 'Hosting', at: hosting?.at, name: domain })
    }
  }
  const response = web?.data?.https?.chain?.find((row: Payload) => typeof row.header_ms === 'number')
    ?? web?.data?.http?.chain?.find((row: Payload) => typeof row.header_ms === 'number')
  const indicators = Object.entries(response?.headers ?? {}).filter(([key]) =>
    ['cf-ray','via','x-vercel-id','x-amz-cf-id','x-served-by'].includes(key))
  return { domain, run, dns, addresses: [...addresses.values()], response, indicators }
}

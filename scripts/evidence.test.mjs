import assert from 'node:assert/strict'
import test from 'node:test'
import { investigationEvidence } from '../modules/domain-investigation/evidence.ts'
import { addressEntityId, domainEntityId } from '../modules/core-types/entity-identity.ts'

test('view identities preserve the canonical hostname and address keys', () => {
  assert.equal(domainEntityId('Example.COM.'), 'domain:example.com')
  assert.equal(addressEntityId('2001:0db8:0:0:0:0:0:1'), 'ip:2001:db8::1')
  assert.equal(addressEntityId('0:0:0:0:0:ffff:c000:201'), 'ip:::ffff:192.0.2.1')
})

test('merges all IPv4 and IPv6 observations with collected hosting evidence', () => {
  const addresses = [
    { type: 1, data: '192.0.2.10', TTL: 180 },
    { type: 28, data: '2001:db8::20', TTL: 220 },
  ]
  const result = investigationEvidence([
    { stage: 'Investigation', status: 'started', data: { domain: 'example.com' } },
    { stage: 'DNS', status: 'completed', at: '2026-11-30T08:00:00Z', data: { observations: [
      { source: 'First resolver', answers: addresses },
      { source: 'Second resolver', answers: addresses.slice(0, 1) },
    ] } },
    { stage: 'Hosting', status: 'completed', data: { records: [{ ip: '192.0.2.10', geo: { message: 'Unavailable' } }] } },
    { stage: 'Web', status: 'completed', data: { https: { chain: [{ header_ms: 0, headers: { via: ['proxy'] } }] } } },
  ])
  assert.deepEqual(result.addresses.map(({ ip, family }) => [ip, family]), [['192.0.2.10', 'IPv4'], ['2001:db8::20', 'IPv6']])
  assert.equal(result.addresses[0].observations.length, 2)
  assert.equal(result.addresses[0].observations[0].ttl, 180)
  assert.equal(result.addresses[0].hosting.geo.message, 'Unavailable')
  assert.equal(result.response.header_ms, 0)
  assert.deepEqual(result.indicators, [['via', ['proxy']]])
})

test('retains unavailable status without creating addresses or proxy indicators', () => {
  const result = investigationEvidence([
    { stage: 'Investigation', status: 'started', data: { domain: 'example.com' } },
    { stage: 'DNS', status: 'unavailable', data: { message: 'Network unavailable' } },
    { stage: 'Investigation', status: 'cancelled', data: null },
  ])
  assert.equal(result.domain, 'example.com')
  assert.equal(result.run.status, 'cancelled')
  assert.equal(result.dns.status, 'unavailable')
  assert.deepEqual(result.addresses, [])
  assert.deepEqual(result.indicators, [])
})

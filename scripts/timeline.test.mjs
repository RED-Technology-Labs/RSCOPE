import assert from 'node:assert/strict'
import test from 'node:test'
import { projectTimeline, stageAt } from '../modules/timeline-engine/timeline.ts'

function event(sequence, stage, status, seconds) {
  return { sequence, stage, status, at: new Date(seconds * 1000).toISOString() }
}
test('projects parallel stages, evidence timing and run dependencies', () => {
  const root = event(1, 'Investigation', 'started', 10)
  const dns = event(2, 'DNS', 'started', 11)
  const web = event(3, 'Web', 'started', 11)
  const dnsEnd = { ...event(4, 'DNS', 'completed', 13), data: { result: 'evidence' } }
  const timeline = projectTimeline([dnsEnd, root, web, dns, event(5, 'Web', 'unavailable', 14), event(6, 'Investigation', 'completed', 15)])
  assert.equal(timeline.length, 5000)
  const rows = timeline.rows.slice(1)
  assert.deepEqual(rows.map(row => [row.start, row.duration, row.lane, row.parent]), [[1000,2000,1,1],[1000,3000,2,1]])
  assert.equal(stageAt(rows[0], 500), 'pending')
  assert.equal(stageAt(rows[0], 1500), 'running')
  assert.equal(stageAt(rows[0], 3000), 'completed')
  assert.equal(stageAt(rows[1], 4000), 'unavailable')
  assert.deepEqual(rows[0].last, dnsEnd)
})
test('marks cancelled unfinished stages without inventing durations', () => {
  const { rows } = projectTimeline([event(1,'Investigation','started',0), event(2,'Mail','started',.5), event(3,'Investigation','cancelled',1)])
  assert.equal(rows[1].duration, null)
  assert.equal(stageAt(rows[1], 800), 'running')
  assert.equal(stageAt(rows[1], 1000), 'cancelled')
})

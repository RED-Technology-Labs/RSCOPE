export type TimelineEvent = { sequence: number; stage: string; status: string; at: string }
export type TimelineStage<T extends TimelineEvent> = {
  id: number; stage: string; start: number; end: number; duration: number | null
  status: string; lane: number; started: T; last: T; parent?: number
}

export function projectTimeline<T extends TimelineEvent>(events: readonly T[]) {
  const ordered = events.map(event => ({ event, timestamp: Date.parse(event.at) }))
    .filter(point => Number.isFinite(point.timestamp)).sort((a, b) => a.timestamp - b.timestamp || a.event.sequence - b.event.sequence)
  const origin = ordered[0]?.timestamp ?? 0
  const length = (ordered.at(-1)?.timestamp ?? origin) - origin
  const rows: TimelineStage<T>[] = []
  const open = new Map<string, TimelineStage<T>>()
  const root = ordered.find(point => point.event.stage === 'Investigation' && point.event.status === 'started')?.event.sequence
  let nextLane = 1
  for (const { event, timestamp } of ordered) {
    const offset = timestamp - origin
    const previous = open.get(event.stage)
    if (previous && event.status !== 'started') {
      previous.end = offset
      previous.duration = offset - previous.start
      previous.status = event.status
      previous.last = event
      open.delete(event.stage)
      continue
    }
    const row = { id: event.sequence, stage: event.stage, start: offset, end: event.status === 'started' ? length : offset,
      duration: null, status: event.status, lane: event.sequence === root ? 0 : nextLane++,
      started: event, last: event, parent: event.sequence === root ? undefined : root }
    rows.push(row)
    if (event.status === 'started') open.set(event.stage, row)
  }
  const terminal = rows.find(row => row.id === root && row.status !== 'started')
  if (terminal) for (const row of open.values()) row.status = terminal.status === 'cancelled' ? 'cancelled' : 'unavailable'
  return { origin, length, rows }
}

export function stageAt<T extends TimelineEvent>(row: TimelineStage<T>, elapsed: number) {
  if (elapsed < row.start) return 'pending'
  if (row.duration === null && row.started.status !== 'started') return row.status
  return elapsed < row.end ? 'running' : row.status === 'started' ? 'running' : row.status
}

import type { Event } from '../../../modules/core-types/model'
import { inspect } from '../../stores/workspace'
import { GeoDatasetSettings } from './GeoDatasetSettings'
import { useInvestigationSnapshot } from './useInvestigationSnapshot'

export function DomainSources({ events, replaying }: { events: Event[]; replaying: boolean }) {
  const latest = events.at(-1)
  const result = useInvestigationSnapshot(replaying ? undefined : latest?.id, latest?.sequence ?? 0)
  const snapshot = result?.snapshot
  return <div className="domain-evidence" aria-label="Sources & Datasets">
    <h2>Sources &amp; Datasets</h2>
    {result?.error && <p role="alert">{result.error}</p>}
    {replaying && <p>Showing recorded stage outcomes at the replay cursor.</p>}
    <div className="relationships">
      {events.filter(event => event.stage !== 'Investigation' && event.status !== 'started').map(event =>
        <button type="button" key={event.sequence} onClick={() => inspect({
          title: event.stage, data: { status: event.status, collected_at: event.at, evidence: event.data },
        })}><span>{event.stage}</span><small>{event.status}</small></button>)}
      {snapshot?.sources.map(source => {
        const observations = snapshot.observations.filter(observation => observation.source_id === source.id)
        const failures = snapshot.errors.filter(error => error.source_id === source.id)
        return <button type="button" key={source.id} onClick={() => inspect({
          title: source.name, data: { ...source, observations, errors: failures },
        })}><span>{source.name}</span><small>{observations.length} observations · {failures.length} recorded errors</small></button>
      })}
    </div>
    <GeoDatasetSettings/>
  </div>
}

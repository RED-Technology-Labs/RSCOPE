import { useEffect, useState } from 'react'
import { useWorkspace } from '../../stores/workspace'
import { stored } from '../../services/workspace.service'
import type { Event } from '../../../modules/core-types/model'

export function useEvidenceRun() {
  const { tabs, tabId, id, events } = useWorkspace()
  const resource = tabs.find(tab => tab.id === tabId)?.resource ?? id
  const [saved, setSaved] = useState<{ id: string; events: Event[]; error?: string }>()
  useEffect(() => {
    if (!resource || resource === id) return
    let alive = true
    void stored(resource).then(events => {
      if (alive) setSaved({ id: resource, events })
    }).catch(error => {
      if (alive) setSaved({ id: resource, events: [], error: String(error) })
    })
    return () => { alive = false }
  }, [resource, id])
  if (resource === id) return { resource, events, loading: false, isCurrent: true }
  if (saved?.id === resource) return { resource, events: saved.events, loading: false, error: saved.error, isCurrent: false }
  return { resource, events: [], loading: !!resource, isCurrent: false }
}

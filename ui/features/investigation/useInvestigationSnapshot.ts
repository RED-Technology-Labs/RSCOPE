import { useEffect, useState } from 'react'
import type { InvestigationSnapshot } from '../../../modules/core-types/investigation'
import { storedSnapshot } from '../../services/workspace.service'

export function useInvestigationSnapshot(resource: string | undefined, revision: number) {
  const [result, setResult] = useState<{ resource: string; revision: number; snapshot?: InvestigationSnapshot; error?: string }>()
  useEffect(() => {
    if (!resource) return
    let current = true
    void storedSnapshot(resource).then(snapshot => {
      if (current) setResult({ resource, revision, snapshot: snapshot ?? undefined })
    }).catch(error => {
      if (current) setResult({ resource, revision, error: String(error) })
    })
    return () => { current = false }
  }, [resource, revision])
  return result?.resource === resource && result?.revision === revision ? result : undefined
}

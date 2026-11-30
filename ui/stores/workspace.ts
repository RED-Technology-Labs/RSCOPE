import { create } from 'zustand'
import { defaultTab, type WorkspaceTab } from '../app/workspace.types'
import type { Event, Payload, Point, Run } from '../../modules/core-types/model'

type Workspace = {
  module: string
  tabs: WorkspaceTab[]
  tabId: string
  id: string
  active: string
  events: Event[]
  runs: Run[]
  inspectorOpen: boolean
  cameraReset: number
  result: { title: string; data: Payload } | null
  local: Point | null
  replay: number | null
}
export const useWorkspace = create<Workspace>(() => ({
  module: 'Investigation', tabs: [defaultTab], tabId: defaultTab.id, id: '', active: '', events: [], runs: [], inspectorOpen: true, cameraReset: 0, result: null, local: null, replay: null,
}))
export const update = useWorkspace.setState

export function inspect(result: NonNullable<Workspace['result']>) {
  update({ result, inspectorOpen: true })
}

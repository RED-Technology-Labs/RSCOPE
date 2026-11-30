import { create } from 'zustand'
import type { Event, Payload, Point, Run } from './model'

type Workspace = {
  module: string
  tabs: string[]
  id: string
  active: string
  events: Event[]
  runs: Run[]
  result: { title: string; data: Payload } | null
  local: Point | null
  replay: number | null
}
export const useWorkspace = create<Workspace>(() => ({
  module: 'Investigation', tabs: ['Investigation'], id: '', active: '', events: [], runs: [], result: null, local: null, replay: null,
}))
export const update = useWorkspace.setState

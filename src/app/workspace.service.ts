import { invoke } from '@tauri-apps/api/core'
import type { Event, Run } from '../model'
import { update, useWorkspace } from '../workspace'
export const go = (module: string) => update(s => ({ module, tabs: s.tabs.includes(module) ? s.tabs : [...s.tabs, module] }))
export const loadHistory = () => invoke<Run[]>('history').then(runs => update({ runs }))
export const stored = (id: string) => invoke<Event[]>('events', { id })

export function visible(s: ReturnType<typeof useWorkspace.getState>) {
  return s.replay === null ? s.events : s.events.slice(0, s.replay)
}

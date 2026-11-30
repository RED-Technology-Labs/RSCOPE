import { invoke } from '@tauri-apps/api/core'
import type { Event, Run } from '../../modules/core-types/model'
import type { InvestigationSnapshot } from '../../modules/core-types/investigation'
import { update, useWorkspace } from '../stores/workspace'
import { makeTab, type WorkspaceTab } from '../app/workspace.types'

export function activate(tab: WorkspaceTab) {
  update({ module: tab.title, tabId: tab.id })
}
export function go(title: string, resource?: string, newTab = false) {
  const tab = makeTab(title, resource, newTab ? crypto.randomUUID() : undefined)
  update(s => ({ module: title, tabId: tab.id, tabs: s.tabs.some(t => t.id === tab.id) ? s.tabs : [...s.tabs, tab] }))
}
export const loadHistory = () => invoke<Run[]>('history').then(runs => update({ runs }))
export const stored = (id: string) => invoke<Event[]>('events', { id })
export const storedSnapshot = (id: string) => invoke<InvestigationSnapshot | null>('investigation_snapshot', { id })

export function visible(s: ReturnType<typeof useWorkspace.getState>) {
  return s.replay === null ? s.events : s.events.slice(0, s.replay)
}

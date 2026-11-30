export type WorkspaceKind = 'domain' | 'ip' | 'asn' | 'globe' | 'server' | 'database' | 'topology' | 'scenario' | 'json' | 'timeline' | 'module'
export type WorkspaceTab = { id: string; title: string; kind: WorkspaceKind; resource?: string; dirty?: boolean }

const kinds: Record<string, WorkspaceKind> = {
  Investigation: 'domain', Globe: 'globe', Infrastructure: 'topology', JSON: 'json', '3D Timeline': 'timeline',
  'IP investigation': 'ip', 'ASN investigation': 'asn', 'Linux Servers': 'server', 'Windows Systems': 'server',
  Databases: 'database', Network: 'topology', Scenarios: 'scenario',
}
export function makeTab(title: string, resource?: string, instance?: string): WorkspaceTab {
  return { id: JSON.stringify([title, resource ?? '', instance ?? '']), title, kind: kinds[title] ?? 'module', resource }
}
export const defaultTab = makeTab('Investigation')
export function restoreTabs(saved: (string | WorkspaceTab)[], allowed: (title: string) => boolean) {
  return [...new Map(saved.flatMap(item => {
    if (typeof item === 'string') return allowed(item) ? [[makeTab(item).id, makeTab(item)] as const] : []
    if (!item || typeof item.id !== 'string' || !allowed(item.title)) return []
    return [[item.id, { ...item, kind: makeTab(item.title).kind }] as const]
  })).values()]
}

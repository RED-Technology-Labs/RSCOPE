import {
  Activity, Bell, Boxes, ChartNoAxesCombined, FlaskConical, Globe2, GraduationCap, History,
  Network, Puzzle, Search, Server, Settings, ShieldCheck, Workflow, type LucideIcon,
} from 'lucide-react'

export type ProductGroup = 'Discovery' | 'Infrastructure' | 'Observability' | 'Engineering & System'
type NavigationBase = { id: string; label: string; icon: LucideIcon; group: ProductGroup }
export type ComingSoonEntry = NavigationBase & {
  status: 'coming-soon'; destination: `planned:${string}`; description: string; capabilities: readonly string[]
}
type ImplementedEntry = NavigationBase & {
  status: 'implemented'; destination: 'Investigation' | 'History' | 'Settings'
}
export type ProductEntry = ComingSoonEntry | ImplementedEntry

export const productGroups: readonly ProductGroup[] = ['Discovery', 'Infrastructure', 'Observability', 'Engineering & System']
export const investigationViews = ['Globe', 'Infrastructure', '3D Timeline', 'JSON']
export const workspaceLabel = (route: string) => route === 'Infrastructure' ? 'Investigation topology' : route
function future(id: string, label: string, icon: LucideIcon, group: ProductGroup, description: string, capabilities: readonly string[]): ComingSoonEntry {
  return { id, label, icon, group, status: 'coming-soon', destination: `planned:${id}`, description, capabilities }
}

export const productNavigation: readonly ProductEntry[] = [
  { id: 'investigations', label: 'Investigations', icon: Search, group: 'Discovery', status: 'implemented', destination: 'Investigation' },
  future('internet', 'Internet Intelligence', Globe2, 'Discovery', 'A dedicated workspace for comparing public internet evidence across assets.', ['Domains and DNS', 'IP, ASN and BGP', 'Subdomains and WHOIS / RDAP', 'TLS, CDN and proxy', 'Mail intelligence']),
  future('infrastructure', 'Infrastructure', Server, 'Infrastructure', 'Inventory and manage infrastructure connected with explicit authorization.', ['Linux and Windows servers', 'SSH connections and remote agents', 'Containers and Docker', 'Databases, services and processes', 'Filesystems and storage']),
  future('network', 'Network', Network, 'Infrastructure', 'Organize discovered network assets and connectivity evidence.', ['Network discovery and devices', 'Interfaces, ports and protocols', 'Traffic and connectivity analysis']),
  future('security', 'Security', ShieldCheck, 'Infrastructure', 'Review security findings and risk evidence in one workspace.', ['Findings and vulnerabilities', 'Exposed services and misconfigurations', 'Security events and risk analysis']),
  future('monitoring', 'Monitoring', Activity, 'Observability', 'Follow infrastructure and service health using recorded measurements.', ['CPU, memory and disk', 'Network metrics', 'Service health and historical metrics']),
  future('performance', 'Performance', ChartNoAxesCombined, 'Observability', 'Investigate changes in infrastructure performance over time.', ['Latency and response time', 'Throughput and bottlenecks', 'Root cause and performance history']),
  future('topology', 'Topology', Workflow, 'Observability', 'Explore logical infrastructure relationships across connected assets.', ['Infrastructure graphs', 'Dependency mapping', 'Network and service relationships', 'Interactive topology exploration']),
  future('alerts', 'Alerts', Bell, 'Observability', 'Review alerts and manage how they are delivered.', ['Active alerts and rules', 'Notification channels', 'Alert history']),
  future('architecture', 'Architecture Lab', Boxes, 'Engineering & System', 'Create and review system architecture plans.', ['Architecture builder', 'Component library', 'Visual system design']),
  future('simulation', 'Simulation Lab', FlaskConical, 'Engineering & System', 'Model infrastructure scenarios in a dedicated simulation workspace.', ['Scenario builder', 'Failure simulation', 'What-if analysis']),
  future('learning', 'Learning Lab', GraduationCap, 'Engineering & System', 'Explore infrastructure concepts through guided exercises.', ['Interactive lessons', 'Network labs', 'Protocol explorer', 'Educational simulations']),
  { id: 'history', label: 'History', icon: History, group: 'Engineering & System', status: 'implemented', destination: 'History' },
  future('extensions', 'Extensions', Puzzle, 'Engineering & System', 'Manage the integrations that extend R-SCOPE.', ['Plugins and collectors', 'Integrations and agent extensions', 'Extension management']),
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Engineering & System', status: 'implemented', destination: 'Settings' },
]

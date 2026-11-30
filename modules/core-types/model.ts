export type Payload = Record<string, any>
export type Event = { version?: number; id: string; sequence: number; stage: string; status: string; at: string; data: Payload | null }
export type Run = { id: string; domain: string; started: string; status: string }
export type Point = { id: string; title: string; latitude: number; longitude: number; data: Payload; local?: boolean }
export const stages = ['DNS', 'Registration', 'Hosting', 'Web', 'Certificates', 'Mail']
export const time = (value: string) => new Date(value).toLocaleTimeString()

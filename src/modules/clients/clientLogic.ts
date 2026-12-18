import type { Client } from '@/db/types'

export const PLATFORM_SUGGESTIONS = ['VGen', 'Twitch', 'Discord', 'Instagram', 'Other']
export type ClientFilter = 'active' | 'archived'

export interface ClientFormValues {
  username: string
  displayName: string
  platform: string
  email: string
  discord: string
  notes: string
}

export type ClientErrors = Partial<Record<'username' | 'displayName' | 'email', string>>

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateClient(v: ClientFormValues): ClientErrors {
  const e: ClientErrors = {}
  if (!v.username.trim()) e.username = 'Lo username è obbligatorio'
  if (!v.displayName.trim()) e.displayName = 'Il nome visualizzato è obbligatorio'
  if (v.email.trim() && !EMAIL_RE.test(v.email.trim())) e.email = 'Formato email non valido'
  return e
}

export const normalizeUsername = (s: string) => s.trim().replace(/^@+/, '')

export function toClientData(v: ClientFormValues) {
  return {
    username: normalizeUsername(v.username),
    displayName: v.displayName.trim(),
    platform: v.platform.trim() || 'VGen',
    email: v.email.trim() || undefined,
    discord: v.discord.trim() || undefined,
    notes: v.notes.trim(),
  }
}

export function emptyValues(c?: Client): ClientFormValues {
  return {
    username: c?.username ?? '',
    displayName: c?.displayName ?? '',
    platform: c?.platform ?? 'VGen',
    email: c?.email ?? '',
    discord: c?.discord ?? '',
    notes: c?.notes ?? '',
  }
}

export function matchesQuery(c: Client, query: string): boolean {
  const q = query.trim().toLowerCase().replace(/^@/, '')
  if (!q) return true
  return [c.username, c.displayName, c.code, c.discord, c.email].some((f) => !!f && f.toLowerCase().includes(q))
}

export function filterClients(list: Client[], query: string, filter: ClientFilter): Client[] {
  return list
    .filter((c) => (filter === 'archived' ? c.archived : !c.archived))
    .filter((c) => matchesQuery(c, query))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }))
}

export function formatDate(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' })
}

export interface OrderStat {
  count: number
  last?: string
}
export function orderStats(orders: { clientId: string; createdAt: string }[]): Map<string, OrderStat> {
  const m = new Map<string, OrderStat>()
  for (const o of orders) {
    const s = m.get(o.clientId) ?? { count: 0 }
    s.count++
    if (!s.last || o.createdAt > s.last) s.last = o.createdAt
    m.set(o.clientId, s)
  }
  return m
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

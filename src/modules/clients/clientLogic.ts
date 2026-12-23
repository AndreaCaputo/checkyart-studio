import type { Client, ClientLinks, PaletteColor } from '@/db/types'
import { locale, t } from '@/i18n'

export type ClientFilter = 'active' | 'archived'

/* ---------------- Link helpers ---------------- */

export type LinkKind =
  | 'vgen' | 'twitch' | 'instagram' | 'x' | 'youtube' | 'tiktok' | 'bluesky'
  | 'twitter' | 'discord' | 'kofi' | 'patreon' | 'other'

const HOST_KINDS: [RegExp, LinkKind][] = [
  [/(^|\.)vgen\.co$/, 'vgen'],
  [/(^|\.)twitch\.tv$/, 'twitch'],
  [/(^|\.)instagram\.com$|^instagr\.am$/, 'instagram'],
  [/(^|\.)(x\.com|twitter\.com)$/, 'x'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'youtube'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)bsky\.app$|(^|\.)bsky\.social$/, 'bluesky'],
  [/(^|\.)discord\.(com|gg)$/, 'discord'],
  [/(^|\.)ko-fi\.com$/, 'kofi'],
  [/(^|\.)patreon\.com$/, 'patreon'],
]

export const KIND_LABEL: Record<LinkKind, string> = {
  vgen: 'VGen', twitch: 'Twitch', instagram: 'Instagram', x: 'X', twitter: 'X', youtube: 'YouTube',
  tiktok: 'TikTok', bluesky: 'Bluesky', discord: 'Discord', kofi: 'Ko-fi', patreon: 'Patreon',
  get other() {
    return t('clients.link.other')
  },
}

const PLATFORM_BASE: Record<'vgen' | 'twitch' | 'instagram', string> = {
  vgen: 'https://vgen.co/',
  twitch: 'https://twitch.tv/',
  instagram: 'https://instagram.com/',
}

/**
 * Gentle URL normalisation. Accepts "vgen.co/luna", "//x.com/a", "https://…".
 * Returns '' for empty input and null when it can't be a valid URL.
 */
export function normalizeUrl(input: string): string | null {
  let s = input.trim()
  if (!s) return ''
  if (/\s/.test(s)) return null
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    /* has scheme */
  } else if (/^(mailto|javascript|data):/i.test(s)) {
    return null
  } else {
    s = 'https://' + s.replace(/^\/+/, '')
  }
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (!u.hostname.includes('.') || u.hostname.startsWith('.') || u.hostname.endsWith('.')) return null
    const path = u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, '')
    return `${u.protocol}//${u.host}${path}${u.search}${u.hash}`
  } catch {
    return null
  }
}

/** Like normalizeUrl, but a bare handle ("luna" / "@luna") becomes the platform profile URL. */
export function normalizePlatformUrl(kind: 'vgen' | 'twitch' | 'instagram', input: string): string | null {
  const s = input.trim()
  if (!s) return ''
  // In a platform field a single token is a handle, dots included ("luna.art" on Instagram),
  // unless it is the platform's own domain.
  const host = new URL(PLATFORM_BASE[kind]).hostname
  if (/^@?[\w.-]+$/.test(s) && !s.toLowerCase().replace(/^www\./, '').startsWith(host)) return PLATFORM_BASE[kind] + s.replace(/^@/, '')
  return normalizeUrl(s)
}

export function detectLinkKind(url: string): LinkKind {
  const n = normalizeUrl(url)
  if (!n) return 'other'
  const host = new URL(n).hostname.toLowerCase().replace(/^www\./, '')
  for (const [re, kind] of HOST_KINDS) if (re.test(host)) return kind
  return 'other'
}

/** Short human label for a URL: "@handle" when we can extract one, else the host/path. */
export function linkLabel(url: string): string {
  const n = normalizeUrl(url)
  if (!n) return url.trim()
  const u = new URL(n)
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  const segs = u.pathname.split('/').filter(Boolean).map((x) => decodeURIComponent(x))
  const kind = detectLinkKind(n)
  let seg: string | undefined
  if (kind === 'youtube') seg = segs.find((x) => x.startsWith('@')) ?? (segs[0] === 'channel' || segs[0] === 'c' || segs[0] === 'user' ? segs[1] : undefined)
  else if (kind === 'bluesky') seg = segs[0] === 'profile' ? segs[1] : segs[0]
  else if (kind === 'vgen' || kind === 'twitch' || kind === 'instagram' || kind === 'x' || kind === 'tiktok' || kind === 'kofi' || kind === 'patreon')
    seg = segs[0]
  if (seg) return '@' + seg.replace(/^@/, '')
  return host + (segs.length ? '/' + segs.join('/') : '')
}

export interface ClientLink {
  kind: LinkKind
  url: string
  label: string
}

/** Ordered list of a client's links: VGen, Twitch, Instagram, then others. */
export function clientLinkList(links: ClientLinks | undefined): ClientLink[] {
  if (!links) return []
  const out: ClientLink[] = []
  const add = (url: string | undefined, kind?: LinkKind) => {
    if (!url) return
    out.push({ kind: kind ?? detectLinkKind(url), url, label: linkLabel(url) })
  }
  add(links.vgen, 'vgen')
  add(links.twitch, 'twitch')
  add(links.instagram, 'instagram')
  for (const u of links.other ?? []) add(u)
  return out
}

/* ---------------- Form values ---------------- */

export interface ClientFormValues {
  name: string
  vgen: string
  twitch: string
  instagram: string
  other: string[]
  discord: string
  email: string
  notes: string
}

export type ClientErrors = Partial<Record<'name' | 'vgen' | 'twitch' | 'instagram' | 'email', string>> & {
  other?: Record<number, string>
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export function validateClient(v: ClientFormValues): ClientErrors {
  const e: ClientErrors = {}
  if (!v.name.trim()) e.name = t('clients.validation.nameRequired')
  for (const k of ['vgen', 'twitch', 'instagram'] as const) {
    if (normalizePlatformUrl(k, v[k]) === null) e[k] = t('clients.validation.invalidLink')
  }
  const other: Record<number, string> = {}
  v.other.forEach((u, i) => {
    if (normalizeUrl(u) === null) other[i] = t('clients.validation.invalidLink')
  })
  if (Object.keys(other).length) e.other = other
  if (v.email.trim() && !EMAIL_RE.test(v.email.trim())) e.email = t('clients.validation.invalidEmail')
  return e
}

export const hasErrors = (e: ClientErrors) => Object.keys(e).length > 0

export const normalizeDiscord = (s: string) => s.trim().replace(/^@+/, '')

/** Data for clientsRepo.create/update (assumes validateClient passed). */
export function toClientData(v: ClientFormValues) {
  const seen = new Set<string>()
  const other: string[] = []
  for (const raw of v.other) {
    const n = normalizeUrl(raw)
    if (n && !seen.has(n.toLowerCase())) {
      seen.add(n.toLowerCase())
      other.push(n)
    }
  }
  const links: ClientLinks = { other }
  const vgen = normalizePlatformUrl('vgen', v.vgen)
  const twitch = normalizePlatformUrl('twitch', v.twitch)
  const instagram = normalizePlatformUrl('instagram', v.instagram)
  if (vgen) links.vgen = vgen
  if (twitch) links.twitch = twitch
  if (instagram) links.instagram = instagram
  return {
    name: v.name.trim(),
    links,
    discord: normalizeDiscord(v.discord) || undefined,
    email: v.email.trim() || undefined,
    notes: v.notes.trim(),
  }
}

export function emptyValues(c?: Client, initialName = ''): ClientFormValues {
  return {
    name: c ? clientName(c) : initialName,
    vgen: c?.links?.vgen ?? '',
    twitch: c?.links?.twitch ?? '',
    instagram: c?.links?.instagram ?? '',
    other: [...(c?.links?.other ?? [])],
    discord: c?.discord ?? '',
    email: c?.email ?? '',
    notes: c?.notes ?? '',
  }
}

/** Display name, tolerant of migrated rows that still only have deprecated fields. */
export function clientName(c: Client): string {
  return c.name || c.displayName || c.username || c.code
}

/* ---------------- Search / list ---------------- */

export function matchesQuery(c: Client, query: string): boolean {
  const q = query.trim().toLowerCase().replace(/^@/, '')
  if (!q) return true
  const fields = [
    clientName(c), c.code, c.discord, c.email,
    c.links?.vgen, c.links?.twitch, c.links?.instagram, ...(c.links?.other ?? []),
    ...clientLinkList(c.links).map((l) => l.label),
  ]
  return fields.some((f) => !!f && f.toLowerCase().replace(/^@/, '').includes(q))
}

export function filterClients(list: Client[], query: string, filter: ClientFilter): Client[] {
  return list
    .filter((c) => (filter === 'archived' ? c.archived : !c.archived))
    .filter((c) => matchesQuery(c, query))
    .sort((a, b) => clientName(a).localeCompare(clientName(b), undefined, { sensitivity: 'base' }))
}

export function formatDate(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString(locale(),{ day: '2-digit', month: 'short', year: 'numeric' })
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

/**
 * Palette to show for each client: the one of the newest commission that has colors,
 * else the newest one saved for that client. Repeated colors are listed once.
 */
export function clientPalettes(
  orders: { clientId: string; createdAt: string; palette: PaletteColor[] }[],
  saved: { clientId?: string; createdAt: string; colors: PaletteColor[] }[] = [],
): Map<string, PaletteColor[]> {
  const out = new Map<string, PaletteColor[]>()
  const add = (rows: { clientId?: string; createdAt: string; colors: PaletteColor[] }[]) => {
    for (const r of [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      if (!r.clientId || !r.colors.length || out.has(r.clientId)) continue
      const seen = new Set<string>()
      out.set(r.clientId, r.colors.filter((c) => !seen.has(c.hex.toUpperCase()) && seen.add(c.hex.toUpperCase())))
    }
  }
  add(orders.map((o) => ({ clientId: o.clientId, createdAt: o.createdAt, colors: o.palette })))
  add(saved)
  return out
}

export function initials(name: string): string {
  const parts = name.trim().replace(/^@+/, '').split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

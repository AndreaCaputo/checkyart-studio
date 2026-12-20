import { t } from '@/i18n'
/** Pure global-search matching and ranking (used by the top bar). */

export type SearchGroupKey = 'orders' | 'clients' | 'assets' | 'services'

export interface SearchResult {
  id: string
  title: string
  subtitle: string
  href: string
}

export interface SearchGroup {
  key: SearchGroupKey
  label: string
  results: SearchResult[]
}

export interface SearchOrder {
  id: string
  code: string
  clientId: string
  status?: string
  items?: { serviceName?: string }[]
  updatedAt?: string
}
export interface SearchClient {
  id: string
  code: string
  name: string
  discord?: string
  archived?: boolean
}
export interface SearchAsset {
  id: string
  code: string
  name: string
  status?: string
}
export interface SearchService {
  id: string
  code?: string
  name: string
  prefix: string
  status?: string
}

export interface SearchInput {
  orders?: SearchOrder[]
  clients?: SearchClient[]
  assets?: SearchAsset[]
  services?: SearchService[]
}

/** Getters so the label follows the current language. */
export const SEARCH_GROUP_LABEL: Record<SearchGroupKey, string> = {
  get orders() { return t('data.lib.group.orders') },
  get clients() { return t('data.lib.group.clients') },
  get assets() { return t('data.lib.group.assets') },
  get services() { return t('data.lib.group.services') },
}

export const normalize = (s: string | undefined | null): string =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

/** Score one field: 3 exact, 2 prefix, 1 word-prefix or substring, 0 no match. */
export function scoreField(field: string | undefined | null, q: string): number {
  const f = normalize(field)
  if (!f || !q) return 0
  if (f === q) return 3
  if (f.startsWith(q)) return 2
  if (f.includes(q)) return 1
  return 0
}

const best = (q: string, ...fields: (string | undefined | null)[]) => Math.max(0, ...fields.map((f) => scoreField(f, q)))

interface Scored {
  r: SearchResult
  score: number
  sortKey: string
}

function rank(list: Scored[], limit: number): SearchResult[] {
  return list
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.sortKey.localeCompare(b.sortKey))
    .slice(0, limit)
    .map((s) => s.r)
}

/**
 * Returns non-empty groups in fixed order (Commissioni, Clienti, Asset, Servizi),
 * at most `limit` results each. Archived assets only show when no active asset matches.
 */
export function searchAll(query: string, input: SearchInput, limit = 5): SearchGroup[] {
  const q = normalize(query)
  if (!q) return []
  const clients = input.clients ?? []
  const clientById = new Map(clients.map((c) => [c.id, c]))

  const orders = rank(
    (input.orders ?? []).map((o) => {
      const c = clientById.get(o.clientId)
      const services = [...new Set((o.items ?? []).map((i) => i.serviceName).filter(Boolean))].join(', ')
      return {
        // Code match ranks slightly above client-name match.
        score: Math.max(scoreField(o.code, q) * 2, best(q, c?.name, c?.discord)),
        sortKey: o.code,
        r: {
          id: o.id,
          title: o.code,
          subtitle: [c?.name ?? t('data.lib.unknownClient'), services].filter(Boolean).join(' · '),
          href: `/commissions/${o.id}`,
        },
      }
    }),
    limit,
  )

  const clientResults = rank(
    clients.map((c) => ({
      score: best(q, c.name, c.code, c.discord),
      sortKey: normalize(c.name),
      r: {
        id: c.id,
        title: c.name,
        subtitle: [c.code, c.discord ? `@${c.discord}` : ''].filter(Boolean).join(' · '),
        href: `/clients/${c.id}`,
      },
    })),
    limit,
  )

  const assetScored = (input.assets ?? []).map((a) => ({
    archived: a.status === 'archived',
    s: {
      score: best(q, a.code, a.name),
      sortKey: a.code,
      r: {
        id: a.id,
        title: a.name || a.code,
        subtitle: a.status === 'archived' ? `${a.code} · archiviato` : a.code,
        href: `/catalog?asset=${a.id}`,
      },
    },
  }))
  const activeAssets = rank(assetScored.filter((x) => !x.archived).map((x) => x.s), limit)
  const assets = activeAssets.length ? activeAssets : rank(assetScored.filter((x) => x.archived).map((x) => x.s), limit)

  const services = rank(
    (input.services ?? []).map((s) => ({
      score: best(q, s.name, s.prefix, s.code),
      sortKey: normalize(s.name),
      r: {
        id: s.id,
        title: s.name,
        subtitle: [s.prefix ? `Prefisso ${s.prefix}` : '', s.status === 'archived' ? 'archiviato' : ''].filter(Boolean).join(' · '),
        href: `/catalog/services/${s.id}`,
      },
    })),
    limit,
  )

  const groups: SearchGroup[] = [
    { key: 'orders', label: SEARCH_GROUP_LABEL.orders, results: orders },
    { key: 'clients', label: SEARCH_GROUP_LABEL.clients, results: clientResults },
    { key: 'assets', label: SEARCH_GROUP_LABEL.assets, results: assets },
    { key: 'services', label: SEARCH_GROUP_LABEL.services, results: services },
  ]
  return groups.filter((g) => g.results.length > 0)
}

/** Flat list in display order, for keyboard navigation. */
export const flattenGroups = (groups: SearchGroup[]): SearchResult[] => groups.flatMap((g) => g.results)

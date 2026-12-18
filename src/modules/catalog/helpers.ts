import type { CatalogItem, CatalogStatus, Category, Service } from '@/db/types'

export type StatusFilter = CatalogStatus | 'all'

/** "summer_emote-01.final.PNG" -> "Summer emote 01 final". */
export function cleanFilename(filename: string): string {
  const base = filename.replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{1,5}$/i, '')
  const cleaned = base
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return 'Untitled'
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

export function parseTags(input: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of input.split(/[,;\n]/)) {
    const t = raw.trim().replace(/^#/, '').toLowerCase()
    if (t && !seen.has(t)) {
      seen.add(t)
      out.push(t)
    }
  }
  return out
}

export function parsePrice(input: string): number | undefined {
  const n = Number(input.replace(',', '.').trim())
  return input.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined
}

export interface CatalogFilter {
  category?: Category
  query?: string
  tag?: string
  status?: StatusFilter
}

const norm = (s: string) => s.toLowerCase()

export function filterCatalog(items: CatalogItem[], f: CatalogFilter): CatalogItem[] {
  const q = norm((f.query ?? '').trim())
  const status = f.status ?? 'active'
  return items
    .filter((i) => {
      if (f.category && i.category !== f.category) return false
      if (status !== 'all' && i.status !== status) return false
      if (f.tag && !i.tags.includes(f.tag)) return false
      if (q) {
        const hay = [i.name, i.code, i.description, ...i.tags].map(norm).join('\n')
        if (!hay.includes(q)) return false
      }
      return true
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function allTags(items: CatalogItem[]): string[] {
  return [...new Set(items.flatMap((i) => i.tags))].sort()
}

export function filterServices(services: Service[], query: string, status: StatusFilter): Service[] {
  const q = norm(query.trim())
  return services
    .filter((s) => (status === 'all' || s.status === status) && (!q || [s.name, s.code, s.description].some((x) => norm(x).includes(q))))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Move element at `index` by `delta` (-1 up / +1 down); returns a new array. */
export function moveItem<T>(arr: T[], index: number, delta: number): T[] {
  const to = index + delta
  if (index < 0 || index >= arr.length || to < 0 || to >= arr.length) return arr
  const next = [...arr]
  const [x] = next.splice(index, 1)
  next.splice(to, 0, x)
  return next
}

export function toggleId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}

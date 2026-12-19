/** Pure catalog logic: membership, filters, grouping, clashes. */
import type { AssetType, CatalogItem, Service, ServiceCategory, UUID } from '@/db/types'

export type AssetStatusFilter = 'active' | 'archived' | 'all'
/** 'all' | 'none' (assets in no service) | a service id. */
export type AssetServiceFilter = 'all' | 'none' | UUID

export interface AssetFilter {
  query?: string
  assetType?: AssetType | 'all'
  status?: AssetStatusFilter
  service?: AssetServiceFilter
}

const norm = (s: string) => s.trim().toLowerCase()

/** Services sorted by category order then service order. */
export function sortServices(services: readonly Service[], categories: readonly ServiceCategory[] = []): Service[] {
  const catOrder = new Map(categories.map((c) => [c.id, c.sortOrder]))
  return [...services].sort(
    (a, b) =>
      (catOrder.get(a.categoryId) ?? 999) - (catOrder.get(b.categoryId) ?? 999) ||
      a.sortOrder - b.sortOrder ||
      a.createdAt.localeCompare(b.createdAt),
  )
}

/** Services of one category in display order. */
export function servicesOfCategory(services: readonly Service[], categoryId: UUID): Service[] {
  return sortServices(services.filter((s) => s.categoryId === categoryId))
}

/** assetId → services that contain it (display order). */
export function membership(services: readonly Service[], categories: readonly ServiceCategory[] = []): Map<UUID, Service[]> {
  const out = new Map<UUID, Service[]>()
  for (const s of sortServices(services, categories))
    for (const id of s.catalogItemIds) {
      const list = out.get(id)
      if (list) list.push(s)
      else out.set(id, [s])
    }
  return out
}

export function filterAssets(
  items: readonly CatalogItem[],
  f: AssetFilter,
  member: Map<UUID, Service[]> = new Map(),
): CatalogItem[] {
  const q = norm(f.query ?? '')
  const status = f.status ?? 'active'
  const type = f.assetType ?? 'all'
  const service = f.service ?? 'all'
  return items
    .filter((i) => {
      if (status !== 'all' && i.status !== status) return false
      if (type !== 'all' && i.assetType !== type) return false
      const svcs = member.get(i.id) ?? []
      if (service === 'none' && svcs.length) return false
      if (service !== 'all' && service !== 'none' && !svcs.some((s) => s.id === service)) return false
      if (q) {
        const hay = [i.name, i.code, i.description, i.notes, ...i.tags, ...svcs.map((s) => s.name)].map(norm).join('\n')
        if (!hay.includes(q)) return false
      }
      return true
    })
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
}

export interface ServiceGroup {
  service: Service
  items: CatalogItem[]
}
export interface CategoryGroup {
  category: ServiceCategory | undefined
  services: ServiceGroup[]
}

/**
 * Category → Service → Assets. Assets keep the service's own order and appear under
 * every service that contains them. `visible` limits which assets are shown (filters);
 * services with no visible asset are dropped unless `keepEmpty`.
 */
export function groupByService(
  categories: readonly ServiceCategory[],
  services: readonly Service[],
  items: readonly CatalogItem[],
  opts: { visible?: Set<UUID>; keepEmpty?: boolean } = {},
): { groups: CategoryGroup[]; unassigned: CatalogItem[] } {
  const byId = new Map(items.map((i) => [i.id, i]))
  const show = (id: UUID) => byId.has(id) && (!opts.visible || opts.visible.has(id))
  const cats = [...categories].sort((a, b) => a.sortOrder - b.sortOrder)
  const known = new Set(cats.map((c) => c.id))
  const groups: CategoryGroup[] = []
  const pushCat = (category: ServiceCategory | undefined, svcs: Service[]) => {
    const sg = sortServices(svcs)
      .map((service) => ({ service, items: service.catalogItemIds.filter(show).map((id) => byId.get(id)!) }))
      .filter((g) => opts.keepEmpty || g.items.length)
    if (sg.length) groups.push({ category, services: sg })
  }
  for (const c of cats) pushCat(c, services.filter((s) => s.categoryId === c.id))
  pushCat(undefined, services.filter((s) => !known.has(s.categoryId)))
  const linked = new Set(services.flatMap((s) => s.catalogItemIds))
  const unassigned = items
    .filter((i) => !linked.has(i.id) && show(i.id))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
  return { groups, unassigned }
}

/** Assets with the same name (trimmed, case-insensitive), excluding `excludeId`. */
export function nameClashes<T extends { id: string; name: string }>(name: string, candidates: readonly T[], excludeId?: string): T[] {
  const n = norm(name)
  if (!n) return []
  return candidates.filter((c) => c.id !== excludeId && norm(c.name) === n)
}

/** For each entry, the index of an earlier entry with the same hash (or -1). */
export function batchDuplicates(hashes: readonly (string | undefined)[]): number[] {
  const first = new Map<string, number>()
  return hashes.map((h, i) => {
    if (!h) return -1
    const f = first.get(h)
    if (f !== undefined) return f
    first.set(h, i)
    return -1
  })
}

/** Map the legacy `?category=ych|custom|badge` param (or a real id) to a category id. */
export function resolveCategoryParam(param: string | null, categories: readonly ServiceCategory[]): UUID | undefined {
  if (!param) return undefined
  if (categories.some((c) => c.id === param)) return param
  const legacy: Record<string, string> = { ych: 'cat-ych', custom: 'cat-custom', badge: 'cat-badges', badges: 'cat-badges' }
  const id = legacy[param.toLowerCase()]
  if (id && categories.some((c) => c.id === id)) return id
  return categories.find((c) => norm(c.name) === norm(param))?.id
}

/** Recompute `sameAs` (earlier entry with the same image) after entries were removed or replaced. */
export function relinkSameAs<T extends { key: string; hash?: string; sameAs?: string }>(list: readonly T[]): T[] {
  const dup = batchDuplicates(list.map((p) => p.hash))
  return list.map((p, i) => {
    const sameAs = dup[i] >= 0 ? list[dup[i]].key : undefined
    return sameAs === p.sameAs ? p : { ...p, sameAs }
  })
}

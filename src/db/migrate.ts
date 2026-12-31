/**
 * v2 → v3 data migration as pure functions over table rows.
 * Used by the Dexie upgrade (db.ts) AND by restoreBackup for older backups, so a
 * device upgrade and an old backup import produce exactly the same data.
 *
 * Rules:
 * - Existing asset codes are never renamed. Asset counters are seeded at
 *   max(old counter, highest number already used with that prefix), so new codes
 *   never collide with or reuse old ones.
 * - v2 orders had one category/service; their items get that service as snapshot.
 *   An old `totalPrice` (typed by hand) becomes the order's `priceOverride`.
 */
import {
  DEFAULT_CODE_PREFIXES,
  DEFAULT_PRICING_RULES,
  SEED_CATEGORY_IDS,
  type AssetType,
  type CatalogItem,
  type Category,
  type CategoryKind,
  type Client,
  type CodePrefixes,
  type Counter,
  type Order,
  type OrderItem,
  type Service,
  type ServiceCategory,
} from './types'

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
export type Tables = Record<string, Row[]>

export const SCHEMA_V3 = 3

/** Defaults of the versions that wrote the old data. Frozen: today's (one letter for assets) are not valid service prefixes. */
const LEGACY_CATALOG_PREFIXES: CodePrefixes['catalog'] = { ych: 'YSU', custom: 'CST', badge: 'BDG' }

const legacyKind = (c: Category | undefined): CategoryKind => (c === 'ych' ? 'ych' : 'custom')
const legacyType = (c: Category | undefined): AssetType => (c === 'badge' ? 'badge' : 'emote')
const legacyCategoryId = (c: Category | undefined) => SEED_CATEGORY_IDS[c ?? 'custom'] ?? SEED_CATEGORY_IDS.custom

export function seedCategories(now: string): ServiceCategory[] {
  const base = { schemaVersion: SCHEMA_V3, createdAt: now, updatedAt: now, archived: false }
  return [
    { ...base, id: SEED_CATEGORY_IDS.ych, name: 'YCH', kind: 'ych', sortOrder: 0 },
    { ...base, id: SEED_CATEGORY_IDS.custom, name: 'CUSTOM', kind: 'custom', sortOrder: 1 },
    { ...base, id: SEED_CATEGORY_IDS.badge, name: 'BADGES', kind: 'custom', sortOrder: 2 },
  ]
}

export function readPrefixes(settings: Row[]): CodePrefixes {
  const stored = (settings.find((s) => s.key === 'codePrefixes')?.value ?? {}) as Partial<CodePrefixes>
  return { ...DEFAULT_CODE_PREFIXES, ...stored, catalog: { ...LEGACY_CATALOG_PREFIXES, ...(stored.catalog ?? {}) } }
}

export function migrateClient(c: Row): Client {
  if (c.schemaVersion >= SCHEMA_V3 && typeof c.name === 'string') return c as Client
  // i18n-ignore: fallback name is persisted by the migration, so it must not depend on the UI language
  const name = String(c.displayName || c.username || c.name || 'Cliente').trim()
  return {
    ...c,
    name,
    links: c.links ?? { other: [] },
    notes: c.notes ?? '',
    archived: !!c.archived,
    schemaVersion: SCHEMA_V3,
  } as Client
}

export function migrateCatalogItem(i: Row): CatalogItem {
  if (i.schemaVersion >= SCHEMA_V3 && i.assetType) return i as CatalogItem
  return {
    ...i,
    assetType: legacyType(i.category),
    notes: i.notes ?? '',
    tags: i.tags ?? [],
    status: i.status ?? 'active',
    schemaVersion: SCHEMA_V3,
  } as CatalogItem
}

export function migrateService(s: Row, index: number, prefixes: CodePrefixes, items: Map<string, Row>): Service {
  if (s.schemaVersion >= SCHEMA_V3 && s.categoryId) return s as Service
  const cat = (s.category ?? 'custom') as Category
  // Inherit the prefix actually used by its assets when they agree, else the category default.
  const used = new Set(
    (s.catalogItemIds ?? []).map((id: string) => /^([A-Za-z]+)\d+$/.exec(items.get(id)?.code ?? '')?.[1]).filter(Boolean),
  )
  const prefix = used.size === 1 ? ([...used][0] as string) : prefixes.catalog[cat]
  return {
    ...s,
    categoryId: legacyCategoryId(cat),
    assetType: legacyType(cat),
    prefix,
    status: s.status === 'archived' ? 'archived' : 'open',
    sortOrder: s.sortOrder ?? index,
    catalogItemIds: s.catalogItemIds ?? [],
    schemaVersion: SCHEMA_V3,
  } as Service
}

export function migrateOrder(o: Row, services: Map<string, Row>, items: Map<string, Row>): Order {
  if (o.schemaVersion >= SCHEMA_V3 && o.pricingRules) return o as Order
  const service = o.serviceId ? services.get(o.serviceId) : undefined
  const cat = o.category as Category | undefined
  const lines: OrderItem[] = (o.items ?? []).map((it: Row) => {
    const asset = it.catalogItemId ? items.get(it.catalogItemId) : undefined
    return {
      ...it,
      notes: it.notes ?? '',
      serviceId: it.serviceId ?? service?.id,
      serviceName: it.serviceName ?? service?.name ?? '',
      assetType: it.assetType ?? legacyType(cat ?? asset?.category),
      kind: it.kind ?? legacyKind(cat ?? asset?.category),
      unitPrice: it.unitPrice ?? asset?.price ?? service?.price ?? 0,
    }
  })
  const total = typeof o.totalPrice === 'number' ? o.totalPrice : undefined
  return {
    ...o,
    items: lines,
    rush: o.rush ?? 'standard',
    commercial: !!o.commercial,
    privacy: o.privacy ?? { option: 'public', notes: '' },
    pricingRules: o.pricingRules ?? DEFAULT_PRICING_RULES,
    priceOverride: o.priceOverride ?? total,
    totalPrice: total,
    schemaVersion: SCHEMA_V3,
  } as Order
}

const CODE_RE = /^([A-Za-z]+)(\d+)$/

/**
 * Asset counters become `asset|<PREFIX>`, seeded so the next code is above every
 * code ever issued with that prefix (old counter or existing asset, whichever is higher).
 */
export function migrateCounters(counters: Row[], catalogItems: Row[], prefixes: CodePrefixes): Counter[] {
  const out = new Map<string, number>()
  const bump = (key: string, v: number) => out.set(key, Math.max(out.get(key) ?? 0, v))
  for (const c of counters) {
    const m = /^catalog:(\w+)\|(.+)$/.exec(c.key)
    if (m) bump(`asset|${m[2]}`, c.value)
    else bump(c.key, c.value)
  }
  for (const i of catalogItems) {
    const m = CODE_RE.exec(i.code ?? '')
    if (m) bump(`asset|${m[1]}`, Number(m[2]))
  }
  // Make sure the default prefixes have a counter row so previews are cheap.
  for (const p of Object.values(prefixes.catalog)) bump(`asset|${p}`, 0)
  return [...out].map(([key, value]) => ({ key, value }))
}

/** Migrate every table of a v1/v2 dataset to v3. Pure: returns new arrays. */
export function migrateTablesToV3(tables: Tables, now = new Date().toISOString()): Tables {
  const prefixes = readPrefixes(tables.settings ?? [])
  const rawItems = tables.catalogItems ?? []
  const itemsById = new Map(rawItems.map((i) => [i.id, i]))
  const rawServices = [...(tables.services ?? [])].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
  const servicesById = new Map(rawServices.map((s) => [s.id, s]))
  const categories = tables.categories?.length ? tables.categories : seedCategories(now)
  return {
    ...tables,
    categories,
    clients: (tables.clients ?? []).map(migrateClient),
    catalogItems: rawItems.map(migrateCatalogItem),
    services: rawServices.map((s, i) => migrateService(s, i, prefixes, itemsById)),
    orders: (tables.orders ?? []).map((o) => migrateOrder(o, servicesById, itemsById)),
    counters: migrateCounters(tables.counters ?? [], rawItems, prefixes),
  }
}

/**
 * Rows written in the old shape after the upgrade (a 1.0 tab left open keeps writing into
 * the v3 database). Returns only what needs rewriting; v3 rows are never touched, so an
 * artist's later edits (e.g. a changed prefix) survive.
 */
export function repairStaleRows(tables: Tables): Tables {
  const stale = (r: Row) => (r.schemaVersion ?? 1) < SCHEMA_V3
  const out: Tables = {}
  const items = tables.catalogItems ?? []
  const services = tables.services ?? []
  const itemsById = new Map(items.map((i) => [i.id, i]))
  const servicesById = new Map(services.map((x) => [x.id, x]))
  const prefixes = readPrefixes(tables.settings ?? [])
  const pick = (name: string, fn: (r: Row, i: number) => Row) => {
    const rows = (tables[name] ?? []).filter(stale)
    if (rows.length) out[name] = rows.map(fn)
  }
  pick('clients', (c) => migrateClient(c))
  pick('catalogItems', (i) => migrateCatalogItem(i))
  pick('services', (x, i) => migrateService(x, services.length + i, prefixes, itemsById))
  pick('orders', (o) => migrateOrder(o, servicesById, itemsById))
  const counters = tables.counters ?? []
  if (counters.some((c) => String(c.key).startsWith('catalog:'))) out.counters = migrateCounters(counters, items, prefixes)
  return out
}

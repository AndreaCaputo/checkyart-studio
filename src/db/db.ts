import Dexie, { type EntityTable } from 'dexie'
import { migrateTablesToV3, repairStaleRows, seedCategories, type Tables } from './migrate'
import type {
  CatalogItem,
  Client,
  Counter,
  Order,
  PortfolioWork,
  Preset,
  SavedPalette,
  Service,
  ServiceCategory,
  SliceSet,
  Setting,
  StoredFile,
  Template,
} from './types'

export class CheckyartDB extends Dexie {
  clients!: EntityTable<Client, 'id'>
  catalogItems!: EntityTable<CatalogItem, 'id'>
  services!: EntityTable<Service, 'id'>
  orders!: EntityTable<Order, 'id'>
  templates!: EntityTable<Template, 'id'>
  presets!: EntityTable<Preset, 'id'>
  files!: EntityTable<StoredFile, 'id'>
  settings!: EntityTable<Setting, 'key'>
  counters!: EntityTable<Counter, 'key'>
  sliceSets!: EntityTable<SliceSet, 'id'>
  palettes!: EntityTable<SavedPalette, 'id'>
  categories!: EntityTable<ServiceCategory, 'id'>
  portfolio!: EntityTable<PortfolioWork, 'id'>

  constructor(name = 'checkyart-studio') {
    super(name)
    this.version(1).stores({
      clients: 'id, &code, username, displayName, archived, createdAt',
      catalogItems: 'id, &code, category, status, name, createdAt, *tags',
      services: 'id, &code, category, status, createdAt',
      orders: 'id, &code, clientId, status, category, serviceId, createdAt, updatedAt',
      templates: 'id, &code, orderId, createdAt',
      presets: 'id, kind, name',
      files: 'id, kind, createdAt',
      settings: 'key',
      counters: 'key',
    })
    // v2: Auto-Slicer output sets and the palette library.
    this.version(2).stores({
      sliceSets: 'id, orderId, templateId, createdAt',
      palettes: 'id, name, clientId, createdAt',
    })
    // v3 (app 2.0): categories table, multi-service cart, per-service code prefixes,
    // pricing snapshot, deadlines, file hashes. See migrate.ts.
    this.version(3)
      .stores({
        categories: 'id, sortOrder, archived',
        clients: 'id, &code, name, archived, createdAt',
        catalogItems: 'id, &code, assetType, status, name, createdAt, *tags',
        services: 'id, &code, categoryId, status, sortOrder, createdAt',
        orders: 'id, &code, clientId, status, createdAt, updatedAt',
        files: 'id, kind, createdAt, hash',
      })
      .upgrade(async (tx) => {
        const read = ['categories', 'clients', 'catalogItems', 'services', 'orders', 'counters', 'settings']
        const tables: Tables = {}
        for (const n of read) tables[n] = await tx.table(n).toArray()
        const out = migrateTablesToV3(tables)
        for (const n of ['categories', 'clients', 'catalogItems', 'services', 'orders']) await tx.table(n).bulkPut(out[n])
        await tx.table('counters').clear()
        await tx.table('counters').bulkPut(out.counters)
      })
    // A 1.0 tab left open can still write old-shaped rows after the upgrade: fix them on open.
    this.on('ready', (vipDb) => {
      const names = ['clients', 'catalogItems', 'services', 'orders', 'counters', 'settings']
      return vipDb.transaction('rw', names, async () => {
        const tables: Tables = {}
        for (const n of names) tables[n] = await vipDb.table(n).toArray()
        const fixed = repairStaleRows(tables)
        for (const [n, rows] of Object.entries(fixed)) {
          if (n === 'counters') await vipDb.table(n).clear()
          await vipDb.table(n).bulkPut(rows)
        }
      })
    })
    // v4 (app 3.0): service options and per-commission choices. Purely additive optional
    // fields, so no row is rewritten; the bump only makes older open tabs step aside.
    this.version(4).stores({})
    // v5 (app 3.1): payments, phases, revisions. Additive as well.
    this.version(5).stores({})
    // v6 (app 3.2): slot rules, timers, fixed license fees, percentage add-ons. Additive as well.
    this.version(6).stores({})
    // v7 (app 3.3): portfolio works, a new table. Nothing existing is touched.
    this.version(7).stores({ portfolio: 'id, sortOrder' })
    // Fresh installs skip upgrades: seed the default categories here.
    this.on('populate', (tx) => {
      tx.table('categories').bulkAdd(seedCategories(new Date().toISOString()))
    })
  }
}

export const db = new CheckyartDB()

// Another tab (or a newer app version) is upgrading the database: this tab's code is
// now out of date and must not keep writing old-shaped rows. Close and reload.
if (typeof window !== 'undefined') {
  db.on('versionchange', () => {
    db.close()
    window.location.reload()
    return false
  })
}

/** All table names, in a stable order (used by backup/restore). */
export const TABLE_NAMES = [
  'categories',
  'clients',
  'catalogItems',
  'services',
  'orders',
  'templates',
  'presets',
  'sliceSets',
  'palettes',
  'portfolio',
  'settings',
  'counters',
] as const

export type TableName = (typeof TABLE_NAMES)[number]

// @vitest-environment node
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { CheckyartDB } from './db'
import { nextAssetCode, peekAssetCode, validatePrefix } from './codes'
import { catalogRepo, clientsRepo, servicesRepo } from './repos'
import { restoreBackup, validateBackup } from './backup'
import { SEED_CATEGORY_IDS } from './types'

let n = 0
const name = () => `mig-${Date.now()}-${n++}`
const T = '2026-12-01T10:00:00.000Z'
const meta = (id: string) => ({ id, schemaVersion: 1, createdAt: T, updatedAt: T })

/** Production-shaped v2 rows (as written by app 1.0.0). */
const v2Rows = {
  clients: [{ ...meta('c1'), code: 'CLT-001', username: 'luna', displayName: 'LunaVtuber', platform: 'VGen', notes: 'hi', archived: false }],
  catalogItems: [
    { ...meta('i1'), code: 'YSU001', category: 'ych', name: 'Eating', description: '', tags: [], status: 'active' },
    { ...meta('i2'), code: 'YSU002', category: 'ych', name: 'Happy', description: '', tags: [], status: 'active' },
    { ...meta('i4'), code: 'YSU004', category: 'ych', name: 'Hype', description: '', tags: [], status: 'archived' },
    { ...meta('b1'), code: 'BDG001', category: 'badge', name: 'Level 1', description: '', tags: [], status: 'active' },
  ],
  services: [
    { ...meta('s1'), code: 'SRV-001', category: 'ych', name: 'Summer YCH', description: '', price: 12, catalogItemIds: ['i1', 'i2', 'i4'], status: 'active' },
    { ...meta('s2'), code: 'SRV-002', category: 'badge', name: 'Sub badges', description: '', catalogItemIds: ['b1'], status: 'archived' },
  ],
  orders: [
    {
      ...meta('o1'), code: 'ORD-0001', clientId: 'c1', status: 'in_progress', category: 'ych', serviceId: 's1',
      items: [{ id: 'l1', catalogItemId: 'i1', code: 'YSU001', name: 'Eating', notes: '' }, { id: 'l2', catalogItemId: 'i1', code: 'YSU001', name: 'Eating', notes: '' }],
      platforms: ['twitch'], palette: [], referenceFileIds: [], notes: '', templateIds: ['t1'], generatedFileIds: [], totalPrice: 36,
      statusHistory: [{ status: 'draft', at: T }],
    },
  ],
  counters: [{ key: 'client|CLT-', value: 1 }, { key: 'order|ORD-', value: 1 }, { key: 'catalog:ych|YSU', value: 3 }, { key: 'catalog:badge|BDG', value: 1 }],
  settings: [] as unknown[],
}

async function seedV2(dbName: string) {
  const old = new Dexie(dbName)
  old.version(1).stores({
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
  old.version(2).stores({ sliceSets: 'id, orderId, templateId, createdAt', palettes: 'id, name, clientId, createdAt' })
  await old.open()
  for (const [t, rows] of Object.entries(v2Rows)) if (rows.length) await old.table(t).bulkAdd(rows)
  old.close()
}

async function checkMigrated(db: CheckyartDB) {
  // Categories seeded, services mapped, nothing lost.
  expect((await db.categories.orderBy('sortOrder').toArray()).map((c) => c.name)).toEqual(['YCH', 'CUSTOM', 'BADGES'])
  const s1 = (await db.services.get('s1'))!
  expect(s1).toMatchObject({ categoryId: SEED_CATEGORY_IDS.ych, prefix: 'YSU', status: 'open', assetType: 'emote', catalogItemIds: ['i1', 'i2', 'i4'] })
  expect((await db.services.get('s2'))!).toMatchObject({ categoryId: SEED_CATEGORY_IDS.badge, status: 'archived', assetType: 'badge', prefix: 'BDG' })
  // Codes never renamed.
  expect((await db.catalogItems.toArray()).map((i) => i.code).sort()).toEqual(['BDG001', 'YSU001', 'YSU002', 'YSU004'])
  expect((await db.catalogItems.get('b1'))!.assetType).toBe('badge')
  // Client name.
  expect((await db.clients.get('c1'))!).toMatchObject({ name: 'LunaVtuber', notes: 'hi' })
  // Order: lines snapshot their service and price; the hand-typed total is kept as override.
  const o = (await db.orders.get('o1'))!
  expect(o.items.map((i) => [i.serviceId, i.serviceName, i.unitPrice, i.kind, i.assetType])).toEqual([
    ['s1', 'Summer YCH', 12, 'ych', 'emote'],
    ['s1', 'Summer YCH', 12, 'ych', 'emote'],
  ])
  expect(o).toMatchObject({ clientId: 'c1', templateIds: ['t1'], priceOverride: 36, totalPrice: 36, rush: 'standard', commercial: false })
  // Counter seeded above the highest existing code (YSU004 > old counter 3).
  expect(await peekAssetCode('YSU', db)).toBe('YSU005')
  expect(await nextAssetCode('BDG', db)).toBe('BDG002')
  expect(await nextAssetCode('CST', db)).toBe('CST001')
}

describe('v2 → v3 migration', () => {
  it('upgrades an existing v2 IndexedDB in place', async () => {
    const dbName = name()
    await seedV2(dbName)
    const db = new CheckyartDB(dbName)
    await db.open()
    expect(db.verno).toBe(6)
    await checkMigrated(db)
  })

  it('imports a v1-format backup into the v3 model', async () => {
    const db = new CheckyartDB(name())
    const doc = validateBackup({ format: 'checkyart-backup', formatVersion: 1, exportedAt: T, appVersion: '1.0.0', tables: v2Rows, files: [] })
    await restoreBackup(doc, db)
    await checkMigrated(db)
  })
})

describe('fresh install', () => {
  it('seeds the default categories', async () => {
    const db = new CheckyartDB(name())
    await db.open()
    expect((await db.categories.orderBy('sortOrder').toArray()).map((c) => c.name)).toEqual(['YCH', 'CUSTOM', 'BADGES'])
  })
})

describe('asset codes and integrity (v3)', () => {
  it('codes follow the service prefix, survive prefix changes and are never reused', async () => {
    const db = new CheckyartDB(name())
    await db.open()
    // repos use the default db: run this block against it
    const dflt = (await import('./db')).db
    await dflt.open()
    const svc = await servicesRepo.create({ name: 'Static', categoryId: SEED_CATEGORY_IDS.ych, assetType: 'emote', prefix: 'STA' })
    const a = await catalogRepo.create({ name: 'Sitting', assetType: 'emote' }, { serviceIds: [svc.id] })
    const b = await catalogRepo.create({ name: 'Dancing', assetType: 'emote' }, { serviceIds: [svc.id] })
    expect([a.code, b.code]).toEqual(['STA001', 'STA002'])
    expect((await servicesRepo.get(svc.id))!.catalogItemIds).toEqual([a.id, b.id])
    await servicesRepo.update(svc.id, { prefix: 'STX' })
    expect((await catalogRepo.get(a.id))!.code).toBe('STA001')
    await catalogRepo.remove(b.id)
    expect((await servicesRepo.get(svc.id))!.catalogItemIds).toEqual([a.id])
    expect(await nextAssetCode('STA')).toBe('STA003')
    expect(await validatePrefix('STX')).toMatch(/già usato/)
    expect(await validatePrefix('CLT')).toMatch(/clienti/)
    expect(await validatePrefix('Y1')).toMatch(/lettere/)
    const dup = await servicesRepo.duplicate(svc.id)
    expect(dup.prefix).not.toBe('STX')
    expect(dup.status).toBe('draft')
  })

  it('refuses to delete a client with orders unless asked to cascade', async () => {
    const dflt = (await import('./db')).db
    const c = await clientsRepo.create({ name: 'Mistake' })
    await dflt.orders.add({ ...meta('ox'), code: 'ORD-X', clientId: c.id, referenceFileIds: [], items: [] } as never)
    await expect(clientsRepo.remove(c.id)).rejects.toThrow(/commissioni/)
    await clientsRepo.remove(c.id, { withOrders: true })
    expect(await dflt.clients.get(c.id)).toBeUndefined()
    expect(await dflt.orders.get('ox')).toBeUndefined()
  })
})

describe('default asset prefixes', () => {
  it('assets without a service use the prefixes saved in Settings', async () => {
    const { setCodePrefixes, getCodePrefixes } = await import('./codes')
    const p = await getCodePrefixes()
    await setCodePrefixes({ ...p, catalog: { ...p.catalog, custom: 'FRE', badge: 'BAD' } })
    const e = await catalogRepo.create({ name: 'Loose', assetType: 'emote' })
    const b = await catalogRepo.create({ name: 'Loose badge', assetType: 'badge' })
    expect([e.code, b.code]).toEqual(['FRE001', 'BAD001'])
  })
})

describe('stale rows written by a 1.0 tab after the upgrade', () => {
  it('are repaired on the next open; v3 rows are left alone', async () => {
    const dbName = name()
    await seedV2(dbName)
    const db = new CheckyartDB(dbName)
    await db.open()
    // The artist edits the prefix in 2.0…
    await db.services.update('s1', { prefix: 'SUM' })
    db.close()
    // …while an old tab (v2 schema) keeps writing 1.0-shaped rows.
    const old = new Dexie(dbName)
    old.version(2).stores({ clients: 'id', catalogItems: 'id', services: 'id', orders: 'id', counters: 'key' })
    await old.open()
    await old.table('catalogItems').put({ ...meta('i9'), code: 'YSU009', category: 'ych', name: 'Late', description: '', tags: [], status: 'active' })
    await old.table('services').put({ ...meta('s9'), code: 'SRV-009', category: 'ych', name: 'Late YCH', description: '', price: 5, catalogItemIds: ['i9'], status: 'active' })
    await old.table('counters').put({ key: 'catalog:ych|YSU', value: 9 })
    old.close()

    const again = new CheckyartDB(dbName)
    await again.open()
    expect((await again.services.get('s1'))!.prefix).toBe('SUM')
    expect(await again.services.get('s9')).toMatchObject({ prefix: 'YSU', categoryId: SEED_CATEGORY_IDS.ych, status: 'open', schemaVersion: 3 })
    expect((await again.catalogItems.get('i9'))!.assetType).toBe('emote')
    expect(await again.counters.get('catalog:ych|YSU')).toBeUndefined()
    expect(await peekAssetCode('YSU', again)).toBe('YSU010')
  })
})

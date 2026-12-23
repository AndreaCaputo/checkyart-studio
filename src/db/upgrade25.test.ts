// @vitest-environment node
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { priceOrder } from '@/lib/pricing'
import { nextAssetCode, nextCode } from './codes'
import { CheckyartDB } from './db'

/** The stores exactly as 2.5 declared them. */
function open25(name: string) {
  const d = new Dexie(name)
  d.version(1).stores({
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
  d.version(2).stores({ sliceSets: 'id, orderId, templateId, createdAt', palettes: 'id, name, clientId, createdAt' })
  d.version(3).stores({
    categories: 'id, sortOrder, archived',
    clients: 'id, &code, name, archived, createdAt',
    catalogItems: 'id, &code, assetType, status, name, createdAt, *tags',
    services: 'id, &code, categoryId, status, sortOrder, createdAt',
    orders: 'id, &code, clientId, status, createdAt, updatedAt',
    files: 'id, kind, createdAt, hash',
  })
  return d
}

const rec = { schemaVersion: 3, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' }
const rules = { commercialPct: 100, ndaFee: 100, rushPct: { week: 50, express: 100 } }
const line = (id: string, unitPrice: number) => ({ id, catalogItemId: 'a1', code: 'YSU001', name: 'Eating', notes: '', serviceId: 's1', serviceName: 'Summer', assetType: 'emote', kind: 'ych', unitPrice })
const order = (n: number, over: object) => ({
  ...rec, id: `o${n}`, code: `ORD-000${n}`, clientId: 'c1', status: 'in_progress', items: [line('1', 12.5), line('2', 12.5)], platforms: ['twitch'], palette: [],
  referenceFileIds: [], notes: 'n', templateIds: [], generatedFileIds: [], rush: 'standard', commercial: false, privacy: { option: 'public', notes: '' }, pricingRules: rules, statusHistory: [], ...over,
})

describe('2.5 → 3.0 on an existing device', () => {
  it('keeps every row, file, total and code sequence', async () => {
    const name = 'live-2.5'
    const rows: Record<string, object[]> = {
      categories: [{ ...rec, id: 'cat-ych', name: 'YCH', kind: 'ych', sortOrder: 0, archived: false }],
      clients: [{ ...rec, id: 'c1', code: 'CLT-001', name: 'Mochi', links: { other: [] }, notes: '', archived: false }],
      catalogItems: [{ ...rec, id: 'a1', code: 'YSU001', assetType: 'emote', name: 'Eating', description: '', notes: '', tags: [], status: 'active', imageFileId: 'f1' }],
      services: [{ ...rec, id: 's1', code: 'SRV-001', categoryId: 'cat-ych', name: 'Summer', description: 'd', price: 12.5, assetType: 'emote', prefix: 'YSU', catalogItemIds: ['a1'], coverFileId: 'f1', status: 'open', sortOrder: 0, slots: 3 }],
      orders: [
        order(1, { totalPrice: 25 }),
        order(2, { commercial: true, rush: 'week', privacy: { option: 'nda', notes: '' }, totalPrice: 175 }),
        order(3, { commercial: true, priceOverride: 40, totalPrice: 40 }),
      ],
      settings: [{ key: 'theme', value: 'notte' }],
      counters: [{ key: 'asset|YSU', value: 1 }, { key: 'client|CLT-', value: 1 }],
    }
    const old = open25(name)
    await old.open()
    for (const [t, r] of Object.entries(rows)) await old.table(t).bulkAdd(r)
    await old.table('files').add({ ...rec, id: 'f1', kind: 'catalog', hash: 'h', name: 'x.png', mime: 'image/png', size: 3, blob: new Blob([new Uint8Array([7, 8, 9])]) })
    old.close()

    const db = new CheckyartDB(name)
    await db.open()
    expect(db.verno).toBe(5)
    for (const [t, r] of Object.entries(rows)) expect(await db.table(t).toArray(), t).toEqual(r)
    const blob = (await db.files.get('f1'))!.blob
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([7, 8, 9])
    for (const o of await db.orders.toArray()) expect(priceOrder(o).total, o.code).toBe(o.totalPrice)
    expect(await nextAssetCode('YSU', db)).toBe('YSU002')
    expect(await nextCode('client', db)).toBe('CLT-002')
  })
})

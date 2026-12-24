// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { saveServiceWithDesigns, type PackageInput } from '@/modules/catalog/serviceSave'
import { addServiceLine, groupCart, lineFromAsset, platformOptions, removeLine, validateOrder } from '@/modules/commissions/logic'
import { applyPatch, pick } from '@/modules/commissions/useOrderDraft'
import { DEFAULT_EXPORT_SPECS } from '@/modules/export/platformSpecs'
import { priceOrder } from '@/lib/pricing'
import { effectiveStatus, queueByService } from '@/lib/queue'
import {
  addonsForAsset,
  addonsForService,
  customizablesForAsset,
  itemChoicesText,
  licensesOf,
  remapOptionAssets,
  setCustomization,
  toggleAddon,
} from '@/lib/serviceOptions'
import { exportBackup, parseBackupFile, restoreBackup } from './backup'
import { db } from './db'
import { getFile } from './files'
import { catalogRepo, clientsRepo, emptyOrderData, isFileReferenced, ordersRepo, servicesRepo } from './repos'
import type { AddonGroup, Order, OrderItem } from './types'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const blob = (n: number) => new Blob([new Uint8Array([1, 2, 3, n])], { type: 'image/png' })
const pack = (over: Partial<PackageInput> = {}): PackageInput => ({
  id: 'p1', name: 'FREE Badges', description: '', price: 0, included: true,
  files: [{ id: 'f1', name: 'badge1.png', file: blob(1) }, { id: 'f2', name: 'badge2.png', file: blob(2) }],
  ...over,
})
const group = (assetIds: string[]): AddonGroup => ({
  id: 'g1', title: 'Add-ons', subtitle: 'Optional additions', choice: 'multiple',
  options: [
    { id: 'food', name: 'Food change', subtitle: '', price: 3, assetIds },
    { id: 'extra', name: 'Extra revision', subtitle: '', price: 5, assetIds: [] },
  ],
})

/** "YCH - Summer Emotes + FREE Badges & Flairs": 10 euro per emote, 4 emotes −10%. */
async function summer() {
  const r = await saveServiceWithDesigns({
    data: {
      name: 'Summer', categoryId: 'cat-ych', assetType: 'emote', prefix: 'YSU', price: 10, slots: 1,
      addonGroups: [group(['new-eating'])],
      customizables: [{ id: 'hat', name: 'Hat color', note: '', maxColors: 3, assetIds: ['new-sleep'] }],
      quantityDiscounts: [{ id: 'd', minQty: 4, type: 'pct', value: 10 }],
    },
    linked: [{ newAsset: { key: 'new-eating', name: 'Eating' } }, { newAsset: { key: 'new-sleep', name: 'Sleeping' } }],
    packages: [pack()],
    cover: {},
  })
  const service = (await servicesRepo.get(r.id))!
  const [eating, sleeping] = await Promise.all(service.catalogItemIds.map((id) => catalogRepo.get(id)))
  return { service, eating: eating!, sleeping: sleeping! }
}

const cartOf = (o: Order, ...add: Parameters<typeof lineFromAsset>[]) =>
  add.reduce((f, a) => applyPatch(f, addServiceLine(f, lineFromAsset(...a), a[1])), pick(o))

const newOrder = async () => ordersRepo.create(emptyOrderData((await clientsRepo.create({ name: 'Mochi' })).id))

describe('service options', () => {
  it('options on brand-new designs point at the created assets after the first save', async () => {
    const { service, eating, sleeping } = await summer()
    expect(service.addonGroups![0].options[0].assetIds).toEqual([eating.id])
    expect(addonsForAsset(service, eating.id)[0].options.map((o) => o.id)).toEqual(['food'])
    expect(addonsForAsset(service, sleeping.id)).toEqual([])
    expect(addonsForService(service)[0].options.map((o) => o.id)).toEqual(['extra'])
    expect(customizablesForAsset(service, sleeping.id)).toHaveLength(1)
    expect(service.packages![0].files.every((f) => f.fileId)).toBe(true)
  })

  it('an option whose design is removed disappears instead of applying to the whole service', () => {
    const r = remapOptionAssets({ addonGroups: [group(['a'])], customizables: [] }, () => undefined)
    expect(r.addonGroups![0].options.map((o) => o.id)).toEqual(['extra'])
  })

  it('licenses: defaults, and Personal can never be switched off', () => {
    expect(licensesOf(undefined).map((l) => [l.key, l.enabled, l.pct])).toEqual([['personal', true, 0], ['content', true, 0], ['merch', true, 100]])
    expect(licensesOf({ licenses: [{ key: 'personal', enabled: false, pct: 0 }] })[0].enabled).toBe(true)
  })

  it('single choice replaces the option of the same group; multiple keeps both', () => {
    const g = group([])
    const one = toggleAddon(toggleAddon([], { ...g, choice: 'single' }, g.options[0]), { ...g, choice: 'single' }, g.options[1])
    expect(one.map((a) => a.optionId)).toEqual(['extra'])
    expect(toggleAddon(toggleAddon([], g, g.options[0]), g, g.options[1])).toHaveLength(2)
  })
})

describe('commission choices', () => {
  it('prices assets, discount, add-ons and license per service', async () => {
    const { service, eating } = await summer()
    let f = cartOf(await newOrder(), [eating, service, 'ych'], [eating, service, 'ych'], [eating, service, 'ych'], [eating, service, 'ych'])
    expect(f.serviceSelections![0].packages.map((p) => p.name)).toEqual(['FREE Badges']) // included by itself
    const g = service.addonGroups![0]
    f = applyPatch(f, { items: f.items.map((i, n) => (n === 0 ? { ...i, addons: toggleAddon(i.addons, g, g.options[0]) } : i)) })
    expect(priceOrder(f)).toMatchObject({ base: 40, discount: 4, addons: 3, packages: 0, commercial: 0, total: 39 })
    f = applyPatch(f, { serviceSelections: f.serviceSelections!.map((s) => ({ ...s, license: { key: 'merch' as const, pct: 100 } })) })
    expect(f.commercial).toBe(true)
    expect(priceOrder(f)).toMatchObject({ commercial: 39, commercialPct: 100, total: 78 })
    // Same design, different choices: two rows.
    expect(groupCart(f.items)[0].rows.map((r) => r.qty)).toEqual([1, 3])
  })

  it('a reloaded draft keeps every choice', async () => {
    const { service, sleeping } = await summer()
    const o = await newOrder()
    const f = cartOf(o, [sleeping, service, 'ych'])
    const custom = setCustomization([], service.customizables![0], { value: 'pastel', colors: ['#111111', '#222222', '#333333', '#444444'] })
    const g = service.addonGroups![0]
    const next = applyPatch(f, {
      items: f.items.map((i) => ({ ...i, customizations: custom })),
      serviceSelections: f.serviceSelections!.map((s) => ({ ...s, addons: toggleAddon(s.addons, g, g.options[1]) })),
    })
    await ordersRepo.update(o.id, next)
    const back = pick((await ordersRepo.get(o.id))!)
    expect(back).toEqual(next)
    expect(itemChoicesText(back.items[0])).toBe('Hat color: pastel #111111 #222222 #333333')
  })

  it('a line added without its service record still gets a selection for that service', async () => {
    const { service, eating } = await summer()
    const f = pick(await newOrder())
    expect(applyPatch(f, { items: [lineFromAsset(eating, service, 'ych')] }).serviceSelections![0].serviceId).toBe(service.id)
  })

  it('removing the last asset of a service drops its choices', async () => {
    const { service, eating } = await summer()
    const f = cartOf(await newOrder(), [eating, service, 'ych'])
    expect(applyPatch(f, { items: removeLine(f.items, f.items[0].id) }).serviceSelections).toEqual([])
  })

  it('an illustration-only commission is valid without platforms', () => {
    const items = [{ id: 'x', name: 'Bust', assetType: 'illustration' }] as OrderItem[]
    const base = { clientId: 'c', items, platforms: [], privacy: { option: 'public' as const, notes: '' } }
    expect(validateOrder(base, platformOptions(items, DEFAULT_EXPORT_SPECS))).toEqual([])
    const emotes = [{ ...items[0], assetType: 'emote' as const }]
    expect(validateOrder({ ...base, items: emotes }, platformOptions(emotes, DEFAULT_EXPORT_SPECS))).toHaveLength(1)
  })
})

describe('orders made before 3.0', () => {
  const old = (commercial: boolean) =>
    ({
      ...emptyOrderData('c'), serviceSelections: undefined, commercial, rush: 'week', privacy: { option: 'nda', notes: '' },
      items: [12.35, 12.35, 15.1].map((unitPrice, n) => ({ id: String(n), code: '', name: 'x', notes: '', serviceId: n < 2 ? 'a' : undefined, serviceName: 's', assetType: 'emote', kind: 'ych', unitPrice })),
    }) as unknown as Order
  it.each([[true, 219.4], [false, 159.7]])('keep the same total when read and when opened for editing (commercial %s)', (c, total) => {
    expect(priceOrder(old(c)).total).toBe(total)
    expect(priceOrder(pick(old(c))).total).toBe(total)
    expect(applyPatch(pick(old(c)), { items: old(c).items }).commercial).toBe(c)
  })
})

describe('slots', () => {
  it('a full service waits by itself and reopens when the commission is completed', async () => {
    const { service, eating } = await summer()
    const o = await newOrder()
    await ordersRepo.update(o.id, { ...cartOf(o, [eating, service, 'ych']), status: 'in_progress' })
    const status = async () => {
      const s = (await servicesRepo.get(service.id))!
      return effectiveStatus(s, queueByService([s], await db.orders.toArray()).get(s.id))
    }
    expect(await status()).toEqual({ status: 'waitlist', auto: true, reason: 'slots' })
    await servicesRepo.update(service.id, { whenFull: 'closed' })
    expect(await status()).toEqual({ status: 'closed', auto: true, reason: 'slots' })
    await ordersRepo.setStatus(o.id, 'completed')
    expect(await status()).toEqual({ status: 'open', auto: false })
  })
})

describe('protection', () => {
  it('a service in use cannot be deleted; package files live as long as a commission needs them', async () => {
    const { service, eating } = await summer()
    const o = await newOrder()
    await ordersRepo.update(o.id, cartOf(o, [eating, service, 'ych']))
    await expect(servicesRepo.remove(service.id)).rejects.toThrow()
    const [a, b] = service.packages![0].files.map((f) => f.fileId)

    // Editing the package out of the service does not touch the commission's files.
    await saveServiceWithDesigns({
      serviceId: service.id,
      data: { name: 'Summer', categoryId: 'cat-ych', assetType: 'emote', prefix: 'YSU' },
      linked: service.catalogItemIds.map((existingId) => ({ existingId })),
      packages: [],
      cover: {},
    })
    expect(await getFile(a)).toBeTruthy()
    expect((await servicesRepo.get(service.id))!.addonGroups).toHaveLength(1) // not passed = untouched

    await ordersRepo.setStatus(o.id, 'completed')
    await servicesRepo.remove(service.id)
    expect(await servicesRepo.get(service.id)).toBeUndefined()
    expect(await isFileReferenced(b)).toBe(true)
    await clientsRepo.remove(o.clientId, { withOrders: true })
    expect(await getFile(a)).toBeUndefined()
  })

  it('dropped package files nobody uses are deleted; duplicates share files safely', async () => {
    const { service } = await summer()
    const fid = service.packages![0].files[0].fileId
    const copy = await servicesRepo.duplicate(service.id)
    expect(copy.addonGroups).toEqual(service.addonGroups)
    await servicesRepo.remove(service.id)
    expect(await getFile(fid)).toBeTruthy()
    await servicesRepo.remove(copy.id)
    expect(await getFile(fid)).toBeUndefined()
  })
})

describe('backup', () => {
  it('round-trips options and package files, and still imports a 2.x file', async () => {
    const { service } = await summer()
    const file = await exportBackup()
    const doc = await parseBackupFile(file)
    await db.delete()
    await db.open()
    await restoreBackup(doc)
    expect(await servicesRepo.get(service.id)).toEqual(service)
    expect(await getFile(service.packages![0].files[0].fileId)).toBeTruthy()
    const v2 = new Blob([JSON.stringify({ ...JSON.parse(await file.text()), formatVersion: 2, schemaVersion: 3 })])
    expect((await parseBackupFile(v2)).tables.services).toHaveLength(1)
  })
})

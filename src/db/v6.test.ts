// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { priceOrder } from '@/lib/pricing'
import { effectiveStatus, foldTimer, localTimeIn, queueByService } from '@/lib/queue'
import { addonPrice, chooseAddon, itemChoicesText, licenseExtra, serviceKind, setCustomization, toggleCustomization } from '@/lib/serviceOptions'
import { exportBackup, parseBackupFile, restoreBackup } from './backup'
import { db } from './db'
import { clientsRepo, emptyOrderData, keepsTimer, ordersRepo, servicesRepo } from './repos'
import { DEFAULT_PRICING_RULES, type AddonGroup, type AddonOption, type Order, type OrderItem, type Service, type ServiceTimer, type SlotMode } from './types'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const line = (unitPrice = 10): OrderItem => ({
  id: 'l', code: 'X', name: 'Eating', notes: '', serviceId: 's1', serviceName: 'S', assetType: 'emote', kind: 'ych', unitPrice,
})

describe('slot rules', () => {
  const order = (status: Order['status'], paid = 0, totalPrice = 10) =>
    ({ status, items: [line()], totalPrice, payments: paid ? [{ id: 'p', amount: paid, date: '2026-12-01', note: '' }] : [] }) as unknown as Order
  const orders = [order('draft'), order('pending'), order('pending', 5), order('in_progress'), order('ready_for_review', 10), order('completed', 10)]
  const taken = (slotMode?: SlotMode) => queueByService([{ id: 's1', slots: 4, slotMode } as Service], orders).get('s1')!

  it('counts by request, acceptance or payment; a missing rule works as before 3.2', () => {
    expect(taken()).toEqual(taken('proposal'))
    expect(taken()).toMatchObject({ active: 2, waiting: 2, taken: 2, free: 2, full: false })
    expect(taken('request')).toMatchObject({ taken: 4, free: 0, full: true })
    expect(taken('paid')).toMatchObject({ taken: 2, free: 2 })
  })
  it('a commission with nothing to pay takes a slot once it is in progress', () => {
    const q = queueByService([{ id: 's1', slots: 1, slotMode: 'paid' } as Service], [order('pending', 0, 0), order('in_progress', 0, 0)])
    expect(q.get('s1')!.taken).toBe(1)
  })
})

describe('timer', () => {
  const timer: ServiceTimer = { tz: 'Asia/Tokyo', start: '2027-01-10T18:00', startStatus: 'open', end: '2027-01-12T18:00', endStatus: 'waitlist' }
  const s = (status: Service['status']) => ({ status, timer })
  const before = new Date('2027-01-10T08:59:00Z')
  const during = new Date('2027-01-10T09:00:00Z') // 18:00 in Tokyo
  const after = new Date('2027-01-12T09:00:00Z')

  it('opens and closes at the times of its own timezone', () => {
    expect(localTimeIn('Asia/Tokyo', during)).toBe('2027-01-10T18:00')
    expect(localTimeIn('Asia/Tokyo', new Date('2027-01-09T15:00:00Z'))).toBe('2027-01-10T00:00')
    expect(effectiveStatus(s('closed'), undefined, before)).toMatchObject({ status: 'closed', auto: false })
    expect(effectiveStatus(s('open'), undefined, before)).toMatchObject({ status: 'closed', reason: 'timer' })
    expect(effectiveStatus(s('closed'), undefined, during)).toMatchObject({ status: 'open', reason: 'timer' })
    expect(effectiveStatus(s('closed'), { full: true }, during)).toMatchObject({ status: 'waitlist', reason: 'slots' })
    expect(effectiveStatus(s('closed'), undefined, after)).toMatchObject({ status: 'waitlist', reason: 'timer' })
  })
  it('never publishes a draft or an archived service', () => {
    for (const st of ['draft', 'archived'] as const) expect(effectiveStatus(s(st), undefined, during)).toEqual({ status: st, auto: false })
  })
  it('folding what already happened keeps the shown status', () => {
    for (const now of [before, during, after])
      for (const st of ['open', 'closed', 'waitlist'] as const)
        expect(effectiveStatus(foldTimer(s(st), now), undefined, now).status).toBe(effectiveStatus(s(st), undefined, now).status)
    expect(foldTimer(s('closed'), after)).toEqual({ status: 'waitlist' })
  })
  it('a status picked by hand replaces the timer; duplicates start without it', async () => {
    const x = await servicesRepo.create({ name: 'A', categoryId: 'cat-ych', assetType: 'emote', prefix: 'AAA', status: 'closed', timer, slots: 2, slotMode: 'paid', kind: 'custom' })
    const copy = await servicesRepo.duplicate(x.id)
    expect(copy).toMatchObject({ slotMode: 'paid', kind: 'custom' })
    expect(copy.timer).toBeUndefined()
    await servicesRepo.setStatus(x.id, 'draft')
    await servicesRepo.update(x.id, { timer })
    expect(keepsTimer({ status: 'draft', timer }, 'open', before)).toBe(true) // publishing a draft
    expect(keepsTimer({ status: 'draft', timer }, 'open', during)).toBe(false)
    expect(keepsTimer({ status: 'draft', timer }, 'archived', before)).toBe(false)
    await servicesRepo.update(x.id, { status: 'waitlist' })
    await servicesRepo.setStatus(x.id, 'closed')
    expect((await servicesRepo.get(x.id))!.timer).toBeUndefined()
  })
})

describe('prices', () => {
  const g: AddonGroup = { id: 'g', title: 'G', subtitle: '', choice: 'multiple', options: [] }
  const o = (p: Partial<AddonOption>): AddonOption => ({ id: 'o', name: 'Extra character', subtitle: '', price: 0, assetIds: [], ...p })
  it('percentage add-ons become euros when chosen', () => {
    expect(addonPrice(o({ pct: 80 }), 12.35)).toBe(9.88)
    expect(addonPrice(o({ price: 3 }), 100)).toBe(3)
    const f = { items: [{ ...line(50), addons: [chooseAddon(g, o({ pct: 80 }), 50, 2)] }], commercial: false, privacy: { option: 'public' as const, notes: '' }, rush: 'standard' as const, pricingRules: DEFAULT_PRICING_RULES }
    expect(priceOrder(f)).toMatchObject({ base: 50, addons: 80, total: 130 })
  })
  it('a fixed license fee is charged once per service, and Rush applies to it', () => {
    const f = {
      items: [line(50), { ...line(50), id: 'l2' }],
      serviceSelections: [{ serviceId: 's1', license: { key: 'merch' as const, pct: 0, fee: 30 }, discounts: [], addons: [], packages: [] }],
      commercial: true, privacy: { option: 'public' as const, notes: '' }, rush: 'week' as const, pricingRules: DEFAULT_PRICING_RULES,
    }
    expect(priceOrder(f)).toMatchObject({ base: 100, commercial: 30, rush: 65, total: 195 })
    expect(licenseExtra({ pct: 0, fee: 30 }, (n) => `€${n}`)).toBe('+€30')
    expect(licenseExtra({ pct: 50 }, String)).toBe('+50%')
    expect(licenseExtra({ pct: 0, fee: 0 }, String)).toBeUndefined()
  })
  it('the service kind wins over its folder', () => {
    expect(serviceKind({}, { kind: 'ych' })).toBe('ych')
    expect(serviceKind({ kind: 'custom' }, { kind: 'ych' })).toBe('custom')
  })
})

describe('customizations', () => {
  const c = { id: 'c1', name: 'Hat color', note: '', assetIds: [] }
  it('one picked without details survives saving and backup', async () => {
    const client = await clientsRepo.create({ name: 'Mochi' })
    const customizations = toggleCustomization([], c)
    const order = await ordersRepo.create({ ...emptyOrderData(client.id), items: [{ ...line(), customizations }] })
    const doc = await parseBackupFile(await exportBackup())
    await db.delete()
    await db.open()
    await restoreBackup(doc)
    const back = (await ordersRepo.get(order.id))!.items[0]
    expect(itemChoicesText(back)).toBe('Hat color')
    expect(setCustomization(setCustomization(back.customizations, c, { value: 'red' }), c, { value: '' })).toHaveLength(1)
    expect(toggleCustomization(back.customizations, c)).toEqual([])
  })
})

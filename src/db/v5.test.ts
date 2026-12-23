// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { backupNotice } from '@/lib/backupReminder'
import { collectedIn, isToCollect, parseAmount, paymentSummary, toCollect } from '@/lib/payments'
import { revisionSummary } from '@/lib/progress'
import { newSelection, syncSelections } from '@/lib/serviceOptions'
import { exportBackup, parseBackupFile, restoreBackup } from './backup'
import { db } from './db'
import { clientsRepo, emptyOrderData, ordersRepo } from './repos'
import { getBackupState, setLastBackup } from './settings'
import type { Order, Service } from './types'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const make = async (totalPrice = 100) => {
  const c = await clientsRepo.create({ name: 'Mochi', links: { other: [] }, notes: '' } as never)
  return ordersRepo.create({ ...emptyOrderData(c.id), totalPrice })
}
const order = async (id: string) => (await ordersRepo.get(id))!

describe('payments', () => {
  it('goes from unpaid to deposit to paid, without cent errors', async () => {
    const o = await make(30.3)
    expect(paymentSummary(await order(o.id)).state).toBe('unpaid')
    await Promise.all([
      ordersRepo.addPayment(o.id, { amount: 10.1, date: '2026-12-02', note: '' }),
      ordersRepo.addPayment(o.id, { amount: 10.1, date: '2026-12-01', note: '' }),
    ])
    expect(paymentSummary(await order(o.id))).toMatchObject({ state: 'deposit', paid: 20.2, due: 10.1 })
    expect((await order(o.id)).payments!.map((p) => p.date)).toEqual(['2026-12-01', '2026-12-02'])
    await ordersRepo.addPayment(o.id, { amount: 10.1, date: '2026-12-03', note: '' })
    expect(paymentSummary(await order(o.id))).toMatchObject({ state: 'paid', due: 0, excess: 0 })
    expect(collectedIn([await order(o.id)], (d) => d <= '2026-12-02')).toEqual({ amount: 20.2, count: 2 })
  })

  it('never asks for money on commissions finished before 3.1, but follows the open ones', async () => {
    const old = await make()
    await db.orders.where('id').equals(old.id).modify((o: Order) => {
      delete o.payments
      o.status = 'delivered'
    })
    expect(paymentSummary(await order(old.id)).state).toBe('untracked')
    expect(isToCollect(await order(old.id))).toBe(false)
    await ordersRepo.setStatus(old.id, 'archived')
    expect(isToCollect(await order(old.id))).toBe(false)

    const open = await make(40)
    await db.orders.where('id').equals(open.id).modify((o: Order) => {
      delete o.payments
      o.status = 'in_progress'
    })
    expect(isToCollect(await order(open.id))).toBe(true)
    await ordersRepo.setStatus(open.id, 'completed')
    expect(toCollect(await db.orders.toArray())).toEqual({ count: 1, amount: 40 })
  })

  it('does not count drafts or cancelled commissions', async () => {
    const o = await make()
    expect(isToCollect(await order(o.id))).toBe(false)
    await ordersRepo.setStatus(o.id, 'pending')
    expect(isToCollect(await order(o.id))).toBe(true)
    await ordersRepo.setStatus(o.id, 'archived')
    expect(isToCollect(await order(o.id))).toBe(false)
  })

  it('reads amounts typed in Italian or English', () => {
    expect(['12,5', '€ 12.50', '1.234,50', '1,234.50', '1.500', '20'].map(parseAmount)).toEqual([12.5, 12.5, 1234.5, 1234.5, 1500, 20])
    expect(['', '0', 'abc', '-5', '1,2,3x'].map(parseAmount)).toEqual([undefined, undefined, undefined, undefined, undefined])
  })
})

describe('phases and revisions', () => {
  it('counts revisions against what the services include, or the number set by hand', async () => {
    const svc = (id: string, revisionsIncluded?: number) => ({ id, revisionsIncluded }) as Service
    expect('revisionsIncluded' in newSelection(svc('a'))).toBe(false)
    const items = [{ serviceId: 'a' }, { serviceId: 'b' }, { serviceId: 'c' }] as Order['items']
    const o = await make()
    await ordersRepo.setPhase(o.id, 'sketch')
    await ordersRepo.addRevision(o.id, ' occhi ')
    await ordersRepo.addRevision(o.id)
    expect(revisionSummary(await order(o.id))).toEqual({ used: 2, extra: 0 })
    await ordersRepo.update(o.id, { serviceSelections: syncSelections(items, [], [svc('a', 1), svc('b', 0), svc('c')]) })
    expect(revisionSummary(await order(o.id))).toEqual({ used: 2, included: 1, left: 0, extra: 1 })
    await ordersRepo.setRevisionsIncluded(o.id, 3)
    expect(revisionSummary(await order(o.id))).toEqual({ used: 2, included: 3, left: 1, extra: 0 })
    expect((await order(o.id)).revisions![0]).toMatchObject({ phase: 'sketch', note: 'occhi' })
  })
})

describe('backup reminder', () => {
  const now = new Date('2026-12-23T10:00:00Z')
  it('speaks up only when something could be lost', () => {
    expect(backupNotice({}, now)).toBeNull()
    expect(backupNotice({ changed: '2026-12-22T10:00:00Z' }, now)).toEqual({ kind: 'never' })
    expect(backupNotice({ changed: '2026-12-22T10:00:00Z', snoozedUntil: '2026-12-24T10:00:00Z' }, now)).toBeNull()
    expect(backupNotice({ last: '2026-12-01T10:00:00Z', changed: '2026-11-30T10:00:00Z' }, now)).toBeNull()
    expect(backupNotice({ last: '2026-12-20T10:00:00Z', changed: '2026-12-22T10:00:00Z' }, now)).toBeNull()
    expect(backupNotice({ last: '2026-12-13T10:00:00Z', changed: '2026-12-22T10:00:00Z' }, now)).toEqual({ kind: 'old', days: 10 })
  })

  it('after a restore the last backup is the restored file; payments survive', async () => {
    const o = await make()
    await ordersRepo.addPayment(o.id, { amount: 5, date: '2026-12-01', note: 'PayPal' })
    await setLastBackup('2020-01-01T00:00:00Z')
    const doc = await parseBackupFile(await exportBackup())
    expect(doc.formatVersion).toBe(4)
    await restoreBackup(doc)
    const s = await getBackupState()
    expect(s.last).toBe(doc.exportedAt)
    expect(backupNotice(s, new Date('2030-01-01'))).toBeNull()
    expect((await order(o.id)).payments).toMatchObject([{ amount: 5, note: 'PayPal' }])
  })
})

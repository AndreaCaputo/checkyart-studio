import { describe, expect, it } from 'vitest'
import { priceOrder } from './pricing'
import { daysBetween, daysRemaining, dueLabel, rushMismatch, dateIn } from './time'
import { queueByService } from './queue'
import { DEFAULT_PRICING_RULES, type Order, type OrderItem, type Service } from '@/db/types'

const line = (unitPrice: number, serviceId = 's1'): OrderItem => ({
  id: Math.random().toString(), code: 'X', name: 'x', notes: '', serviceId, serviceName: 'S', assetType: 'emote', kind: 'ych', unitPrice,
})
const base = { items: [line(100)], commercial: false, privacy: { option: 'public' as const, notes: '' }, rush: 'standard' as const, pricingRules: DEFAULT_PRICING_RULES }

describe('pricing', () => {
  it('TEST E: base 100 + commercial 100% + NDA 100 + rush 50% = 400', () => {
    const p = priceOrder({ ...base, commercial: true, privacy: { option: 'nda', notes: '' }, rush: 'week' })
    expect(p).toMatchObject({ base: 100, commercial: 100, privacy: 100, rush: 100, computed: 400, total: 400 })
  })
  it('standard rush and no options add nothing', () => {
    expect(priceOrder(base)).toMatchObject({ commercial: 0, privacy: 0, rush: 0, total: 100 })
  })
  it('rush never applies to the fixed privacy fee', () => {
    const p = priceOrder({ ...base, privacy: { option: 'nda', notes: '' }, rush: 'express' })
    expect(p).toMatchObject({ rush: 100, total: 300 })
  })
  it('sums lines from several services and keeps breakdown under a manual override', () => {
    const p = priceOrder({ ...base, items: [line(12, 'a'), line(12, 'a'), line(15, 'b')], priceOverride: 30 })
    expect(p).toMatchObject({ base: 39, computed: 39, total: 30, overridden: true })
  })
  it('uses the order snapshot rules, not current settings', () => {
    const p = priceOrder({ ...base, commercial: true, pricingRules: { ...DEFAULT_PRICING_RULES, commercialPct: 50 } })
    expect(p.total).toBe(150)
  })
})

describe('deadlines', () => {
  it('counts calendar days across DST changes', () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2) // EU DST starts 28 Mar
    expect(daysBetween('2027-10-30', '2027-11-01')).toBe(2)
  })
  it('uses the deadline timezone for "today"', () => {
    const now = new Date('2026-12-19T23:30:00Z')
    expect(dateIn('Europe/Rome', now)).toBe('2026-12-20')
    expect(dateIn('America/New_York', now)).toBe('2026-12-19')
    expect(daysRemaining({ date: '2026-12-21', tz: 'Europe/Rome' }, now)).toBe(1)
    expect(daysRemaining({ date: '2026-12-21', tz: 'America/New_York' }, now)).toBe(2)
  })
  it('labels', () => {
    expect(dueLabel(-2).tone).toBe('overdue')
    expect(dueLabel(1).label).toBe('Due tomorrow')
    expect(dueLabel(5).label).toBe('Due in 5 days')
  })
  it('warns on rush/deadline mismatch without changing anything', () => {
    expect(rushMismatch('standard', 2)).toMatch(/Rush/)
    expect(rushMismatch('express', 2)).toBeNull()
    expect(rushMismatch('week', 10)).toMatch(/non serve/)
    expect(rushMismatch('week', undefined)).toMatch(/nessuna deadline/)
    expect(rushMismatch('standard', undefined)).toBeNull()
  })
})

describe('queue', () => {
  it('counts active and waiting orders per service and free slots', () => {
    const s = { id: 's1', slots: 3 } as Service
    const o = (status: Order['status']) => ({ status, items: [line(1, 's1')] }) as Order
    const q = queueByService([s], [o('in_progress'), o('ready_for_review'), o('pending'), o('draft'), o('completed')]).get('s1')!
    expect(q).toMatchObject({ active: 2, waiting: 1, free: 1, full: false })
  })
})

import { dateIn as dateInSafe } from './time'
describe('damaged dates', () => {
  it('dateIn returns an empty string instead of throwing', () => {
    expect(dateInSafe('Europe/Rome', new Date('t'))).toBe('')
  })
})

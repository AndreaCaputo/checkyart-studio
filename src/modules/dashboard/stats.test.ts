import { describe, expect, it } from 'vitest'
import { DEFAULT_PRICING_RULES, type Client, type Order, type OrderStatus } from '@/db/types'
import {
  clientInsights,
  deadlinePriority,
  orderValue,
  performance,
  resolvePeriod,
  revenueSeries,
  revenueStats,
  serviceRanking,
  upcomingDeadlines,
} from './stats'

const TZ = 'Europe/Rome'
let n = 0

function order(p: Partial<Order> & { history?: [OrderStatus, string][] }): Order {
  n++
  const createdAt = p.createdAt ?? '2026-03-10T10:00:00.000Z'
  const status = p.status ?? 'pending'
  return {
    id: `o${n}`,
    code: `ORD-${String(n).padStart(4, '0')}`,
    schemaVersion: 3,
    createdAt,
    updatedAt: p.updatedAt ?? createdAt,
    clientId: p.clientId ?? 'c1',
    status,
    items: p.items ?? [
      { id: `i${n}`, code: 'YSU001', name: 'Eating', notes: '', serviceId: 's1', serviceName: 'Summer YCH', assetType: 'emote', kind: 'ych', unitPrice: 50 },
    ],
    platforms: [],
    palette: [],
    referenceFileIds: [],
    notes: '',
    templateIds: [],
    generatedFileIds: [],
    deadline: p.deadline,
    rush: p.rush ?? 'standard',
    commercial: false,
    privacy: { option: 'public', notes: '' },
    pricingRules: DEFAULT_PRICING_RULES,
    totalPrice: 'totalPrice' in p ? p.totalPrice : 100,
    statusHistory: (p.history ?? [[status, createdAt]]).map(([s, at]) => ({ status: s, at })),
  }
}

const client = (id: string, createdAt: string, archived = false): Client => ({
  id,
  code: id,
  schemaVersion: 3,
  createdAt,
  updatedAt: createdAt,
  name: id,
  links: { other: [] },
  notes: '',
  archived,
})

const MARCH = { from: '2026-03-01', to: '2026-03-31' }

describe('resolvePeriod', () => {
  it('presets are inclusive calendar ranges', () => {
    expect(resolvePeriod('this_month', '2026-02-14')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(resolvePeriod('last_month', '2026-01-05')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(resolvePeriod('this_year', '2026-07-01')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(resolvePeriod('all', '2026-07-01')).toEqual({ from: null, to: null })
  })
  it('custom range swaps reversed dates and allows open ends', () => {
    expect(resolvePeriod('custom', 'x', { from: '2026-05-01', to: '2026-04-01' })).toEqual({ from: '2026-04-01', to: '2026-05-01' })
    expect(resolvePeriod('custom', 'x', { from: '2026-05-01' })).toEqual({ from: '2026-05-01', to: null })
  })
})

describe('revenueStats', () => {
  it('assigns by local day in the artist time zone (midnight edge)', () => {
    // 23:30 UTC on Mar 31 is already Apr 1 in Rome.
    const o = order({ createdAt: '2026-03-31T23:30:00.000Z' })
    expect(revenueStats([o], MARCH, TZ).generatedCount).toBe(0)
    expect(revenueStats([o], MARCH, 'UTC').generatedCount).toBe(1)
  })

  it('skips drafts and cancelled archives, keeps archived-after-delivery', () => {
    const draft = order({ status: 'draft' })
    const cancelled = order({ status: 'archived', history: [['pending', '2026-03-02T10:00:00Z'], ['archived', '2026-03-05T10:00:00Z']] })
    const archivedDone = order({
      status: 'archived',
      totalPrice: 200,
      history: [['pending', '2026-03-02T10:00:00Z'], ['delivered', '2026-03-20T10:00:00Z'], ['archived', '2026-03-25T10:00:00Z']],
    })
    const s = revenueStats([draft, cancelled, archivedDone], MARCH, TZ)
    expect(s.generated).toBe(200)
    expect(s.completed).toBe(200) // jumped straight to delivered → still completed
    expect(s.delivered).toBe(200)
    expect(s.generatedCount).toBe(1)
  })

  it('counts each order once per metric even with repeated status entries', () => {
    const o = order({
      status: 'delivered',
      history: [
        ['pending', '2026-03-01T10:00:00Z'],
        ['completed', '2026-03-10T10:00:00Z'],
        ['in_progress', '2026-03-11T10:00:00Z'],
        ['completed', '2026-03-12T10:00:00Z'],
        ['delivered', '2026-04-02T10:00:00Z'],
      ],
    })
    const mar = revenueStats([o], MARCH, TZ)
    expect(mar).toMatchObject({ generated: 100, completed: 100, completedCount: 1, delivered: 0 })
    const apr = revenueStats([o], { from: '2026-04-01', to: '2026-04-30' }, TZ)
    expect(apr).toMatchObject({ generated: 0, completed: 0, delivered: 100 })
  })

  it('falls back to priceOrder when totalPrice is missing', () => {
    const o = order({ totalPrice: undefined })
    expect(orderValue(o)).toBe(50)
    expect(revenueStats([o], MARCH, TZ).generated).toBe(50)
  })

  it('falls back to updatedAt when history lacks the finishing entry', () => {
    const o = order({ status: 'completed', updatedAt: '2026-03-20T10:00:00Z', history: [['pending', '2026-03-01T10:00:00Z']] })
    expect(revenueStats([o], MARCH, TZ).completedCount).toBe(1)
  })

  it('is all zeros on empty data', () => {
    expect(revenueStats([], MARCH, TZ)).toEqual({ generated: 0, generatedCount: 0, completed: 0, completedCount: 0, delivered: 0, deliveredCount: 0 })
  })
})

describe('performance', () => {
  it('splits the cohort created in the period by current state', () => {
    const list = [
      order({ status: 'pending' }),
      order({ status: 'in_progress' }),
      order({ status: 'ready_for_review' }),
      order({ status: 'delivered' }),
      order({ status: 'draft' }),
      order({ status: 'pending', createdAt: '2026-02-01T10:00:00Z' }),
    ]
    expect(performance(list, MARCH, TZ)).toEqual({ total: 4, completed: 1, inProgress: 2, waiting: 1, completionRate: 0.25 })
    expect(performance([], MARCH, TZ).completionRate).toBeNull()
  })
})

describe('clientInsights', () => {
  it('counts new, active and returning clients', () => {
    const clients = [client('a', '2026-01-01T10:00:00Z'), client('b', '2026-03-05T10:00:00Z'), client('c', '2026-03-06T10:00:00Z', true)]
    const orders = [
      order({ clientId: 'a', createdAt: '2026-01-10T10:00:00Z' }),
      order({ clientId: 'a', createdAt: '2026-03-10T10:00:00Z' }),
      order({ clientId: 'b', createdAt: '2026-03-10T10:00:00Z' }),
      order({ clientId: 'b', createdAt: '2026-03-11T10:00:00Z', status: 'draft' }),
      order({ clientId: 'b', createdAt: '2026-04-11T10:00:00Z' }), // after period end
    ]
    expect(clientInsights(orders, clients, MARCH, TZ)).toEqual({ total: 2, newInPeriod: 1, active: 2, returning: 1, returningRate: 0.5 })
    expect(clientInsights(orders, clients, { from: null, to: null }, TZ).returning).toBe(2)
  })
})

describe('serviceRanking', () => {
  const line = (serviceId: string | undefined, serviceName: string) => ({
    id: Math.random().toString(36),
    code: 'X',
    name: 'x',
    notes: '',
    serviceId,
    serviceName,
    assetType: 'emote' as const,
    kind: 'ych' as const,
    unitPrice: 10,
  })
  const orders = [
    order({ items: [line('s1', 'Summer'), line('s1', 'Summer'), line('s1', 'Summer')] }),
    order({ items: [line('s2', 'Badges'), line(undefined, 'Free')] }),
    order({ items: [line('s2', 'Badges')] }),
  ]
  it('by commissions counts one per order', () => {
    expect(serviceRanking(orders, MARCH, TZ, 'commissions').map((r) => [r.name, r.value])).toEqual([
      ['Badges', 2],
      ['Free', 1],
      ['Summer', 1],
    ])
  })
  it('by assets counts cart lines', () => {
    expect(serviceRanking(orders, MARCH, TZ, 'assets')[0]).toMatchObject({ name: 'Summer', value: 3 })
  })
})

describe('revenueSeries', () => {
  it('monthly: 12 buckets ending at the period end, flags the period', () => {
    const s = revenueSeries([order({ totalPrice: 80 })], MARCH, TZ, 'month', '2026-06-01')
    expect(s).toHaveLength(12)
    expect(s[0].key).toBe('2025-04')
    expect(s.at(-1)).toMatchObject({ key: '2026-03', generated: 80, inPeriod: true })
    expect(s.filter((b) => b.inPeriod)).toHaveLength(1)
  })
  it('yearly: from the first order year to the end year', () => {
    const s = revenueSeries([order({ createdAt: '2024-05-01T10:00:00Z' })], { from: null, to: null }, TZ, 'year', '2026-06-01')
    expect(s.map((b) => b.key)).toEqual(['2024', '2025', '2026'])
    expect(s[0].generated).toBe(100)
  })
})

describe('deadlines', () => {
  it('lists open orders with deadline, soonest first', () => {
    const a = order({ deadline: { date: '2026-04-10', tz: TZ } })
    const b = order({ deadline: { date: '2026-04-01', tz: TZ }, status: 'in_progress' })
    const done = order({ deadline: { date: '2026-03-01', tz: TZ }, status: 'delivered' })
    const none = order({})
    expect(upcomingDeadlines([a, b, done, none]).map((o) => o.id)).toEqual([b.id, a.id])
  })
  it('priority: overdue > rush > soon', () => {
    expect(deadlinePriority(-1, 'express')).toBe('overdue')
    expect(deadlinePriority(10, 'week')).toBe('rush')
    expect(deadlinePriority(2, 'standard')).toBe('soon')
    expect(deadlinePriority(9, 'standard')).toBe('normal')
  })
})

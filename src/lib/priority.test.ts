import { describe, expect, it } from 'vitest'
import { DEFAULT_PRICING_RULES, type Order } from '@/db/types'
import { deadlinesByDay, prioritizeOrders, priorityCounts } from './priority'

const TZ = 'Europe/Rome'
// 20 Dec 2026, 12:00 in Rome.
const NOW = new Date('2026-12-20T11:00:00.000Z')
let n = 0

function order(p: Partial<Order> & { due?: string }): Order {
  n++
  return {
    id: p.id ?? `o${n}`,
    code: `ORD-${String(n).padStart(4, '0')}`,
    schemaVersion: 3,
    createdAt: p.createdAt ?? `2026-12-0${(n % 9) + 1}T10:00:00.000Z`,
    updatedAt: '2026-12-10T10:00:00.000Z',
    clientId: 'c1',
    status: p.status ?? 'pending',
    items: [],
    platforms: ['twitch'],
    palette: [],
    referenceFileIds: [],
    notes: '',
    templateIds: [],
    generatedFileIds: [],
    statusHistory: [],
    rush: p.rush ?? 'standard',
    commercial: false,
    privacy: { option: 'public', notes: '' },
    pricingRules: DEFAULT_PRICING_RULES,
    totalPrice: 0,
    ...(p.due ? { deadline: { date: p.due, tz: TZ } } : {}),
  } as Order
}

describe('prioritizeOrders', () => {
  it('orders overdue → Rush → today/tomorrow → later → no deadline', () => {
    const list = prioritizeOrders(
      [
        order({ id: 'none' }),
        order({ id: 'later', due: '2026-12-28' }),
        order({ id: 'tomorrow', due: '2026-12-21' }),
        order({ id: 'rush10', due: '2026-12-30', rush: 'week' }),
        order({ id: 'late', due: '2026-12-18' }),
      ],
      NOW,
    )
    expect(list.map((p) => [p.order.id, p.tier])).toEqual([
      ['late', 'overdue'],
      ['rush10', 'rush'], // the artist's rule: Rush outranks a Standard order due tomorrow
      ['tomorrow', 'soon'],
      ['later', 'later'],
      ['none', 'none'],
    ])
  })

  it('an overdue Rush order is overdue, counted once', () => {
    const list = prioritizeOrders([order({ id: 'x', due: '2026-12-19', rush: 'express' })], NOW)
    expect(list[0].tier).toBe('overdue')
    expect(priorityCounts(list.map((p) => p.order), NOW)).toMatchObject({ overdue: 1, rush: 0 })
  })

  it('same deadline inside a tier: Rush first; no deadline: oldest first', () => {
    const list = prioritizeOrders(
      [
        order({ id: 'late-std', due: '2026-12-15' }),
        order({ id: 'late-rush', due: '2026-12-15', rush: 'week' }),
        order({ id: 'new', createdAt: '2026-12-12T10:00:00.000Z' }),
        order({ id: 'old', createdAt: '2026-11-01T10:00:00.000Z' }),
      ],
      NOW,
    )
    expect(list.map((p) => p.order.id)).toEqual(['late-rush', 'late-std', 'old', 'new'])
  })

  it('leaves drafts and closed orders out', () => {
    const list = prioritizeOrders(
      ['draft', 'completed', 'delivered', 'archived', 'in_progress'].map((status) => order({ status: status as Order['status'], due: '2026-12-18' })),
      NOW,
    )
    expect(list.map((p) => p.order.status)).toEqual(['in_progress'])
  })
})

describe('counters and calendar', () => {
  it('counts each fact once', () => {
    const orders = [
      order({ due: '2026-12-20', status: 'in_progress' }),
      order({ due: '2026-12-20', rush: 'express' }),
      order({ due: '2026-12-10' }),
      order({}),
    ]
    expect(priorityCounts(orders, NOW)).toEqual({ overdue: 1, rush: 1, today: 2, inProgress: 1, pending: 3 })
  })

  it('places deadlines on the next days, Rush flagged', () => {
    const days = deadlinesByDay([order({ due: '2026-12-20' }), order({ due: '2026-12-22', rush: 'week' }), order({ due: '2027-01-30' })], 7, NOW)
    expect(days[0]).toEqual({ count: 1, rush: 0 })
    expect(days[2]).toEqual({ count: 1, rush: 1 })
    expect(days.reduce((s, d) => s + d.count, 0)).toBe(2)
  })
})

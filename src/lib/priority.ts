/**
 * "What do I do next?" — one ordering shared by the dashboard list and its counters,
 * so every open order is counted exactly once, in exactly one tier.
 *
 * Tiers (the artist's rule): overdue → Rush → due today/tomorrow → later deadline → no deadline.
 * An overdue Rush order is overdue (the problem is already happening).
 * Inside a tier: earliest deadline first; on the same date Rush wins; no deadline → oldest order first.
 */
import type { Order, OrderStatus } from '@/db/types'
import { daysRemaining } from './time'

export type PriorityTier = 'overdue' | 'rush' | 'soon' | 'later' | 'none'

export const PRIORITY_TIERS: PriorityTier[] = ['overdue', 'rush', 'soon', 'later', 'none']

/** Orders the artist still has to work on. */
export const OPEN_STATUSES: OrderStatus[] = ['pending', 'in_progress', 'ready_for_review']

export const isOpenOrder = (o: Pick<Order, 'status'>) => OPEN_STATUSES.includes(o.status)

export interface PrioritizedOrder<T extends Order = Order> {
  order: T
  tier: PriorityTier
  /** Calendar days to the deadline in its timezone (negative = overdue), when there is one. */
  days?: number
}

export function priorityTier(o: Order, now: Date = new Date()): { tier: PriorityTier; days?: number } {
  const days = o.deadline ? daysRemaining(o.deadline, now) : undefined
  if (days !== undefined && days < 0) return { tier: 'overdue', days }
  if (o.rush !== 'standard') return { tier: 'rush', days }
  if (days === undefined) return { tier: 'none' }
  return { tier: days <= 1 ? 'soon' : 'later', days }
}

/** Open orders only, sorted by tier, then deadline, then Rush, then age. */
export function prioritizeOrders<T extends Order>(orders: T[], now: Date = new Date()): PrioritizedOrder<T>[] {
  const rank = (t: PriorityTier) => PRIORITY_TIERS.indexOf(t)
  return orders
    .filter(isOpenOrder)
    .map((order) => ({ order, ...priorityTier(order, now) }))
    .sort((a, b) => {
      if (a.tier !== b.tier) return rank(a.tier) - rank(b.tier)
      const da = a.order.deadline?.date
      const dbb = b.order.deadline?.date
      if (da && dbb && da !== dbb) return da.localeCompare(dbb)
      if (da && !dbb) return -1
      if (!da && dbb) return 1
      const ra = a.order.rush !== 'standard' ? 0 : 1
      const rb = b.order.rush !== 'standard' ? 0 : 1
      if (ra !== rb) return ra - rb
      return a.order.createdAt.localeCompare(b.order.createdAt)
    })
}

export interface PriorityCounts {
  overdue: number
  rush: number
  /** Due today (calendar day in the deadline's timezone), Rush or not, not overdue. */
  today: number
  inProgress: number
  pending: number
}

/** Counters for the dashboard line. Overdue and Rush are tiers (disjoint); "today" and statuses are facts. */
export function priorityCounts(orders: Order[], now: Date = new Date()): PriorityCounts {
  const list = prioritizeOrders(orders, now)
  return {
    overdue: list.filter((p) => p.tier === 'overdue').length,
    rush: list.filter((p) => p.tier === 'rush').length,
    today: list.filter((p) => p.days === 0).length,
    inProgress: list.filter((p) => p.order.status === 'in_progress' || p.order.status === 'ready_for_review').length,
    pending: list.filter((p) => p.order.status === 'pending').length,
  }
}

/** Open orders with a deadline on each of the next `n` days (index 0 = today), Rush flagged. */
export function deadlinesByDay(orders: Order[], n: number, now: Date = new Date()): { count: number; rush: number }[] {
  const out = Array.from({ length: n }, () => ({ count: 0, rush: 0 }))
  for (const o of orders) {
    if (!isOpenOrder(o) || !o.deadline) continue
    const d = daysRemaining(o.deadline, now)
    if (d < 0 || d >= n) continue
    out[d].count++
    if (o.rush !== 'standard') out[d].rush++
  }
  return out
}

/**
 * Business Overview: pure aggregations for the Dashboard (no React, no DB, no `new Date()` inside).
 *
 * ── Dates ─────────────────────────────────────────────────────────────────────
 * Every timestamp is turned into a calendar day (YYYY-MM-DD) in the artist's time zone
 * (`dateIn(tz, …)`, Settings → Artist Profile). A period is an inclusive range of days
 * { from, to }; `null` means open-ended (All Time). Comparisons are on day strings,
 * so midnight and DST never move an order into the wrong month.
 *
 * ── Which orders count ("counted" orders) ─────────────────────────────────────
 *   - Drafts never count (they are not requests yet).
 *   - Archived orders count only if they were finished before (their history contains
 *     `completed` or `delivered`): archiving a delivered job must not erase its revenue.
 *     An archived order that was never finished is treated as cancelled → excluded.
 *   - Value of an order = `totalPrice` (final price, override included); for old rows
 *     without it, `priceOrder(order).total`; 0 if it cannot be priced.
 *
 * ── Revenue (each order is counted at most once per metric) ───────────────────
 *   - Generated:      counted orders, assigned to the day they were CREATED (`createdAt`).
 *   - From completed: orders whose work was finished — date of the FIRST history entry
 *                     with status `completed` OR `delivered` (an order that jumps straight
 *                     to delivered is still "completed"). Fallback: `updatedAt` when the
 *                     current status is completed/delivered but history has no entry.
 *   - From delivered: date of the FIRST history entry `delivered` (fallback as above).
 *   Total Revenue (KPI) = Generated. Completed/Delivered are subsets by event date, so
 *   they are shown as breakdown, never added to each other.
 *
 * ── Commissions ───────────────────────────────────────────────────────────────
 *   - Completed Commissions (KPI): orders whose finish date (as above) is in the period.
 *   - Commission Performance: the counted orders CREATED in the period, split by their
 *     CURRENT state: completed (completed/delivered/archived-after-finish), in progress
 *     (in_progress + ready_for_review), waiting (pending). It is a snapshot "as of today".
 *   - Completion Rate = completed ÷ total of that same cohort (never above 100%).
 *
 * ── Clients ───────────────────────────────────────────────────────────────────
 *   - Total Clients: non-archived clients in the registry (not period-dependent).
 *   - New: non-archived clients whose `createdAt` falls in the period (never > Total).
 *   - Active in period: clients with ≥1 non-draft order created in the period.
 *   - Returning: active clients with ≥2 distinct non-draft orders created up to the
 *     period end (all history before it counts). % returning = returning ÷ active.
 *
 * ── Best Selling Service ──────────────────────────────────────────────────────
 *   Over the counted orders created in the period, grouped by cart line `serviceId`
 *   (fallback: snapshot `serviceName`):
 *   - by commissions: number of orders with ≥1 line of that service (one per order);
 *   - by assets: number of cart lines (assets sold) of that service.
 */
import { t } from '@/i18n'
import { serviceLabel } from '@/lib/serviceName'
import { dateIn } from '@/lib/time'
import { priceOrder } from '@/lib/pricing'
import type { Client, Order, OrderStatus } from '@/db/types'

export interface DateRange {
  from: string | null
  to: string | null
}

export type PeriodKind = 'this_month' | 'last_month' | 'this_year' | 'all' | 'custom'

export const PERIOD_LABEL: Record<PeriodKind, string> = {
  get this_month() { return t('dashboard.period.thisMonth') },
  get last_month() { return t('dashboard.period.lastMonth') },
  get this_year() { return t('dashboard.period.thisYear') },
  get all() { return t('dashboard.period.all') },
  get custom() { return t('dashboard.period.custom') },
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Last day of month `m` (1-12) of year `y`. */
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

/** Inclusive day range of a preset, given today's date (YYYY-MM-DD) in the artist tz. */
export function resolvePeriod(kind: PeriodKind, today: string, custom?: { from?: string; to?: string }): DateRange {
  const [y, m] = today.split('-').map(Number)
  switch (kind) {
    case 'this_month':
      return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDay(y, m))}` }
    case 'last_month': {
      const py = m === 1 ? y - 1 : y
      const pm = m === 1 ? 12 : m - 1
      return { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(lastDay(py, pm))}` }
    }
    case 'this_year':
      return { from: `${y}-01-01`, to: `${y}-12-31` }
    case 'all':
      return { from: null, to: null }
    case 'custom': {
      let from = custom?.from || null
      let to = custom?.to || null
      if (from && to && from > to) [from, to] = [to, from]
      return { from, to }
    }
  }
}

export const inRange = (day: string | null | undefined, r: DateRange) =>
  !!day && (r.from === null || day >= r.from) && (r.to === null || day <= r.to)

/** Calendar day of an ISO timestamp in `tz`. */
export const dayOf = (iso: string, tz: string) => dateIn(tz, new Date(iso))

export function orderValue(o: Order): number {
  if (typeof o.totalPrice === 'number' && Number.isFinite(o.totalPrice)) return o.totalPrice
  try {
    const t = priceOrder(o).total
    return Number.isFinite(t) ? t : 0
  } catch {
    return 0
  }
}

const FINISHED: OrderStatus[] = ['completed', 'delivered']

function firstEntry(o: Order, statuses: OrderStatus[]): string | undefined {
  let best: string | undefined
  for (const h of o.statusHistory ?? []) if (statuses.includes(h.status) && (!best || h.at < best)) best = h.at
  return best
}

/** ISO timestamp when the work was finished (completed or delivered), if ever. */
export function finishedAt(o: Order): string | undefined {
  return firstEntry(o, FINISHED) ?? (FINISHED.includes(o.status) ? o.updatedAt : undefined)
}

export function deliveredAt(o: Order): string | undefined {
  return firstEntry(o, ['delivered']) ?? (o.status === 'delivered' ? o.updatedAt : undefined)
}

export const isFinished = (o: Order) => finishedAt(o) !== undefined

/** See header: drafts never count; archived count only if finished before. */
export function isCounted(o: Order): boolean {
  if (o.status === 'draft') return false
  if (o.status === 'archived') return firstEntry(o, FINISHED) !== undefined
  return true
}

/* ---------------- Revenue ---------------- */

export interface RevenueStats {
  generated: number
  generatedCount: number
  completed: number
  completedCount: number
  delivered: number
  deliveredCount: number
}

const cents = (n: number) => Math.round(n * 100) / 100

export function revenueStats(orders: Order[], r: DateRange, tz: string): RevenueStats {
  const s: RevenueStats = { generated: 0, generatedCount: 0, completed: 0, completedCount: 0, delivered: 0, deliveredCount: 0 }
  for (const o of orders) {
    if (!isCounted(o)) continue
    const v = orderValue(o)
    if (inRange(dayOf(o.createdAt, tz), r)) {
      s.generated += v
      s.generatedCount++
    }
    const f = finishedAt(o)
    if (f && inRange(dayOf(f, tz), r)) {
      s.completed += v
      s.completedCount++
    }
    const d = deliveredAt(o)
    if (d && inRange(dayOf(d, tz), r)) {
      s.delivered += v
      s.deliveredCount++
    }
  }
  s.generated = cents(s.generated)
  s.completed = cents(s.completed)
  s.delivered = cents(s.delivered)
  return s
}

/* ---------------- Commission performance ---------------- */

export interface Performance {
  total: number
  completed: number
  inProgress: number
  waiting: number
  /** completed ÷ total (0..1), null when there are no commissions. */
  completionRate: number | null
}

export function performance(orders: Order[], r: DateRange, tz: string): Performance {
  const p = { total: 0, completed: 0, inProgress: 0, waiting: 0 }
  for (const o of orders) {
    if (!isCounted(o) || !inRange(dayOf(o.createdAt, tz), r)) continue
    p.total++
    if (isFinished(o)) p.completed++
    else if (o.status === 'in_progress' || o.status === 'ready_for_review') p.inProgress++
    else p.waiting++ // pending
  }
  return { ...p, completionRate: p.total ? p.completed / p.total : null }
}

/* ---------------- Clients ---------------- */

export interface ClientInsights {
  total: number
  newInPeriod: number
  active: number
  returning: number
  /** returning ÷ active (0..1), null when no active clients. */
  returningRate: number | null
}

export function clientInsights(orders: Order[], clients: Client[], r: DateRange, tz: string): ClientInsights {
  const total = clients.filter((c) => !c.archived).length
  const newInPeriod = clients.filter((c) => !c.archived && inRange(dayOf(c.createdAt, tz), r)).length
  const active = new Set<string>()
  const upToEnd = new Map<string, number>()
  for (const o of orders) {
    if (o.status === 'draft') continue
    const day = dayOf(o.createdAt, tz)
    if (inRange(day, r)) active.add(o.clientId)
    if (r.to === null || day <= r.to) upToEnd.set(o.clientId, (upToEnd.get(o.clientId) ?? 0) + 1)
  }
  let returning = 0
  for (const id of active) if ((upToEnd.get(id) ?? 0) >= 2) returning++
  return { total, newInPeriod, active: active.size, returning, returningRate: active.size ? returning / active.size : null }
}

/* ---------------- Best selling service ---------------- */

export type ServiceMetric = 'commissions' | 'assets'

export interface ServiceRank {
  key: string
  serviceId?: string
  name: string
  value: number
}

export function serviceRanking(orders: Order[], r: DateRange, tz: string, metric: ServiceMetric): ServiceRank[] {
  const map = new Map<string, ServiceRank>()
  for (const o of orders) {
    if (!isCounted(o) || !inRange(dayOf(o.createdAt, tz), r)) continue
    const seen = new Set<string>()
    for (const i of o.items) {
      const key = i.serviceId ?? `name:${serviceLabel(i.serviceName)}`
      const row = map.get(key) ?? { key, serviceId: i.serviceId, name: serviceLabel(i.serviceName), value: 0 }
      if (metric === 'assets') row.value++
      else if (!seen.has(key)) row.value++
      seen.add(key)
      map.set(key, row)
    }
  }
  return [...map.values()].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
}

/* ---------------- Revenue over time ---------------- */

export type Granularity = 'month' | 'year'

export interface RevenueBucket {
  key: string // "2026-03" or "2026"
  generated: number
  completed: number
  count: number
  /** Bucket overlaps the selected period. */
  inPeriod: boolean
}

const monthKey = (y: number, m: number) => `${y}-${pad(m)}`

/**
 * Monthly: the 12 months ending with the month of the period end (or today when open).
 * Yearly: every year from the first counted order (or the period start) to the end year.
 * Generated revenue by creation day; completed revenue by finish day (see header).
 */
export function revenueSeries(orders: Order[], r: DateRange, tz: string, granularity: Granularity, today: string): RevenueBucket[] {
  const end = r.to && r.to < today ? r.to : (r.to ?? today)
  const [ey, em] = end.split('-').map(Number)
  const counted = orders.filter(isCounted)
  const keys: string[] = []
  if (granularity === 'month') {
    for (let k = 11; k >= 0; k--) {
      const idx = ey * 12 + (em - 1) - k
      keys.push(monthKey(Math.floor(idx / 12), (idx % 12) + 1))
    }
  } else {
    let first = ey
    for (const o of counted) first = Math.min(first, Number(dayOf(o.createdAt, tz).slice(0, 4)))
    if (r.from) first = Math.min(first, Number(r.from.slice(0, 4)))
    first = Math.max(first, ey - 9) // at most 10 years on screen
    for (let y = first; y <= ey; y++) keys.push(String(y))
  }
  const len = granularity === 'month' ? 7 : 4
  const buckets = new Map<string, RevenueBucket>(
    keys.map((key) => {
      const from = granularity === 'month' ? `${key}-01` : `${key}-01-01`
      const to = granularity === 'month' ? `${key}-31` : `${key}-12-31`
      const inPeriod = (r.from === null || to >= r.from) && (r.to === null || from <= r.to)
      return [key, { key, generated: 0, completed: 0, count: 0, inPeriod }]
    }),
  )
  for (const o of counted) {
    const v = orderValue(o)
    const g = buckets.get(dayOf(o.createdAt, tz).slice(0, len))
    if (g) {
      g.generated += v
      g.count++
    }
    const f = finishedAt(o)
    const c = f ? buckets.get(dayOf(f, tz).slice(0, len)) : undefined
    if (c) c.completed += v
  }
  return [...buckets.values()].map((b) => ({ ...b, generated: cents(b.generated), completed: cents(b.completed) }))
}

/* ---------------- Deadlines ---------------- */

const CLOSED: OrderStatus[] = ['draft', 'completed', 'delivered', 'archived']

/** Open orders with a deadline, soonest first (overdue on top). */
export function upcomingDeadlines<T extends Order>(orders: T[]): T[] {
  return orders
    .filter((o) => o.deadline && !CLOSED.includes(o.status))
    .sort((a, b) => a.deadline!.date.localeCompare(b.deadline!.date) || a.code.localeCompare(b.code))
}

export type Priority = 'overdue' | 'rush' | 'soon' | 'normal'

/** Overdue beats rush; "soon" = due within 3 days. */
export function deadlinePriority(days: number, rush: Order['rush']): Priority {
  if (days < 0) return 'overdue'
  if (rush !== 'standard') return 'rush'
  if (days <= 3) return 'soon'
  return 'normal'
}

/** Distinct service names of an order's cart, in cart order. */
export const orderServices = (o: Order) => [...new Set(o.items.map((i) => i.serviceName).filter(Boolean).map(serviceLabel))]

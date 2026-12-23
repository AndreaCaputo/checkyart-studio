/**
 * Payments of a commission. Only the payments are stored; Unpaid / Deposit / Paid and
 * the remainder always come from them and from the current total.
 */
import { FINISHED_STATUSES, type Order, type OrderStatus, type Payment } from '@/db/types'

/**
 * `untracked` = finished before 3.1, when payments did not exist: we don't know, so it is
 * never counted as money to collect. `none` = nothing to pay (total 0).
 */
export type PaymentState = 'untracked' | 'none' | 'unpaid' | 'deposit' | 'paid'

const cents = (n: number) => Math.round(n * 100)

export interface PaymentSummary {
  state: PaymentState
  total: number
  paid: number
  /** Still to collect, never negative. */
  due: number
  /** Received beyond the total (the price went down after a payment). */
  excess: number
}

type PayOrder = Pick<Order, 'status' | 'payments' | 'totalPrice'>

export function paymentSummary(o: PayOrder): PaymentSummary {
  const total = cents(o.totalPrice ?? 0)
  const paid = (o.payments ?? []).reduce((s, p) => s + cents(p.amount), 0)
  const due = Math.max(0, total - paid)
  const state: PaymentState =
    !o.payments && FINISHED_STATUSES.includes(o.status) ? 'untracked' : total === 0 && paid === 0 ? 'none' : due === 0 ? 'paid' : paid > 0 ? 'deposit' : 'unpaid'
  return { state, total: total / 100, paid: paid / 100, due: due / 100, excess: Math.max(0, paid - total) / 100 }
}

const wasFinished = (o: Pick<Order, 'statusHistory'>) =>
  (o.statusHistory ?? []).some((h) => h.status === 'completed' || h.status === 'delivered')

/** Drafts are not requests yet; a commission archived before being finished was cancelled. */
export function isToCollect(o: PayOrder & Pick<Order, 'statusHistory'>): boolean {
  if (o.status === 'draft' || (o.status === 'archived' && !wasFinished(o))) return false
  const s = paymentSummary(o)
  return s.state === 'unpaid' || s.state === 'deposit'
}

export const toCollect = (orders: Order[]) => {
  const list = orders.filter(isToCollect)
  return { count: list.length, amount: list.reduce((s, o) => s + cents(paymentSummary(o).due), 0) / 100 }
}

/** Money received in a range of days (payment date, not commission date). */
export function collectedIn(orders: Pick<Order, 'payments'>[], inRange: (day: string) => boolean): { amount: number; count: number } {
  const list = orders.flatMap((o) => o.payments ?? []).filter((p) => inRange(p.date))
  return { amount: list.reduce((s, p) => s + cents(p.amount), 0) / 100, count: list.length }
}

/** "1.234,50", "12,5", "12.50", "€ 20" → number of euros with 2 decimals, or undefined. */
export function parseAmount(input: string): number | undefined {
  let s = input.replace(/[€\s]/g, '')
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
  // A single separator followed by three digits is a thousands separator, as in "1.500".
  if (last >= 0 && s.length - last - 1 <= 2) s = s.slice(0, last).replace(/[.,]/g, '') + '.' + s.slice(last + 1)
  else s = s.replace(/[.,]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return undefined
  const n = Math.round(Number(s) * 100) / 100
  return n > 0 ? n : undefined
}

/** Payments list to store when a status changes: tracking starts while the work is still open. */
export const paymentsOnStatus = (o: { status: OrderStatus; payments?: Payment[] }): Payment[] | undefined =>
  o.payments ?? (FINISHED_STATUSES.includes(o.status) ? undefined : [])

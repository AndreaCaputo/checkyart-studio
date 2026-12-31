/**
 * Simple local queue per service, derived from real orders (no extra table):
 * an order counts for every service it has at least one cart line from.
 *   active  = in_progress + ready_for_review
 *   waiting = pending (drafts are not requests yet)
 *   taken   = orders holding a slot, by the service's `slotMode`:
 *             request  = waiting + active
 *             proposal = active (default)
 *             paid     = waiting + active with at least one payment recorded (a deposit is
 *                        enough); a commission with nothing to pay counts once in progress
 *   free    = slots − taken (only when slots are configured)
 * Finished commissions hold no slot, so completing one frees it.
 */
import { ACTIVE_STATUSES, type Order, type Service, type SlotMode, type UUID } from '@/db/types'
import { paymentSummary } from './payments'

export { effectiveStatus, foldTimer, localTimeIn, timedStatus } from './serviceStatus'

export interface ServiceQueue {
  active: number
  waiting: number
  taken: number
  slots?: number
  free?: number
  full: boolean
}

function takesSlot(o: Order, mode: SlotMode): boolean {
  const active = ACTIVE_STATUSES.includes(o.status)
  if (!active && o.status !== 'pending') return false
  if (mode === 'request') return true
  if (mode === 'proposal') return active
  const { paid, state } = paymentSummary(o)
  return paid > 0 || (active && state === 'none')
}

export function queueByService(services: Service[], orders: Order[]): Map<UUID, ServiceQueue> {
  const out = new Map<UUID, ServiceQueue>()
  for (const s of services) {
    let active = 0
    let waiting = 0
    let taken = 0
    for (const o of orders) {
      if (!o.items.some((i) => i.serviceId === s.id)) continue
      if (ACTIVE_STATUSES.includes(o.status)) active++
      else if (o.status === 'pending') waiting++
      if (takesSlot(o, s.slotMode ?? 'proposal')) taken++
    }
    const free = s.slots !== undefined ? Math.max(0, s.slots - taken) : undefined
    out.set(s.id, { active, waiting, taken, slots: s.slots, free, full: free === 0 })
  }
  return out
}

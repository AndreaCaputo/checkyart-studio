/**
 * Simple local queue per service, derived from real orders (no extra table):
 * an order counts for every service it has at least one cart line from.
 *   active  = in_progress + ready_for_review
 *   waiting = pending (drafts are not requests yet)
 *   free    = slots − active (only when slots are configured)
 */
import { ACTIVE_STATUSES, type Order, type Service, type UUID } from '@/db/types'

export interface ServiceQueue {
  active: number
  waiting: number
  slots?: number
  free?: number
  full: boolean
}

export function queueByService(services: Service[], orders: Order[]): Map<UUID, ServiceQueue> {
  const out = new Map<UUID, ServiceQueue>()
  for (const s of services) {
    let active = 0
    let waiting = 0
    for (const o of orders) {
      if (!o.items.some((i) => i.serviceId === s.id)) continue
      if (ACTIVE_STATUSES.includes(o.status)) active++
      else if (o.status === 'pending') waiting++
    }
    const free = s.slots !== undefined ? Math.max(0, s.slots - active) : undefined
    out.set(s.id, { active, waiting, slots: s.slots, free, full: free === 0 })
  }
  return out
}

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
import { ACTIVE_STATUSES, type Order, type Service, type ServiceStatus, type ServiceTimer, type SlotMode, type UUID } from '@/db/types'
import { paymentSummary } from './payments'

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

/** Wall-clock time of `now` in `tz` as "YYYY-MM-DDTHH:mm": sorts and compares as text. */
export function localTimeIn(tz: string, now: Date = new Date()): string {
  const read = (timeZone?: string) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(now).map((x) => [x.type, x.value]),
    )
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
  }
  try {
    return read(tz)
  } catch {
    return read()
  }
}

type Timed = Pick<Service, 'status' | 'timer'>

/**
 * Status and timer once the moments already passed are applied. Draft and archived services
 * ignore the timer; an open one still waiting for its start is closed. Saving this result changes nothing the artist sees.
 */
export function foldTimer(s: Timed, now: Date = new Date()): { status: ServiceStatus; timer?: ServiceTimer } {
  const { status, timer } = s
  if (!timer || status === 'draft' || status === 'archived') return { status, timer }
  const at = localTimeIn(timer.tz, now)
  if (timer.end && at >= timer.end) return { status: timer.endStatus }
  if (timer.start && at >= timer.start) return { status: timer.startStatus, timer: timer.end ? { ...timer, start: undefined } : undefined }
  return { status: status === 'open' && timer.start ? 'closed' : status, timer }
}

/**
 * Status to show. Derived, never stored:
 * - a timer opens and closes the service at its times;
 * - an open service whose slots are all taken becomes Waitlist (or Closed) by itself, and
 *   reopens as soon as a commission is completed.
 */
export function effectiveStatus(
  s: Timed & Pick<Service, 'whenFull'>,
  q: Pick<ServiceQueue, 'full'> | undefined,
  now: Date = new Date(),
): { status: ServiceStatus; auto: boolean; reason?: 'slots' | 'timer' } {
  const { status } = foldTimer(s, now)
  if (status === 'open' && q?.full) return { status: s.whenFull ?? 'waitlist', auto: true, reason: 'slots' }
  return status !== s.status ? { status, auto: true, reason: 'timer' } : { status, auto: false }
}

/** Status where slots are not known or not relevant (pickers, filters): timer included. */
export const timedStatus = (s: Timed, now?: Date): ServiceStatus => effectiveStatus(s, undefined, now).status

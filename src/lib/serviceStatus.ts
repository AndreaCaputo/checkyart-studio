/** Status of a service at a given moment. Imports nothing but types: the public site uses it too. */
import type { Service, ServiceStatus, ServiceTimer } from '@/db/types'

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
  q: { full: boolean } | undefined,
  now: Date = new Date(),
): { status: ServiceStatus; auto: boolean; reason?: 'slots' | 'timer' } {
  const { status } = foldTimer(s, now)
  if (status === 'open' && q?.full) return { status: s.whenFull ?? 'waitlist', auto: true, reason: 'slots' }
  return status !== s.status ? { status, auto: true, reason: 'timer' } : { status, auto: false }
}

/** Status where slots are not known or not relevant (pickers, filters): timer included. */
export const timedStatus = (s: Timed, now?: Date): ServiceStatus => effectiveStatus(s, undefined, now).status

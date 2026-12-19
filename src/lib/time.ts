/**
 * Dates and deadlines in the artist's IANA timezone.
 * Deadlines are calendar dates (YYYY-MM-DD) + tz; "days remaining" compares calendar
 * dates in that tz, so DST changes never shift a deadline by an hour or a day.
 */
import type { Deadline, RushLevel } from '@/db/types'

/** Calendar date (YYYY-MM-DD) of `now` in `tz`. */
export function dateIn(tz: string, now: Date = new Date()): string {
  if (Number.isNaN(now.getTime())) return '' // a damaged date never crashes a page
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

const toUTC = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, day)
}

/** Whole days from date `a` to date `b` (both YYYY-MM-DD). */
export const daysBetween = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 86_400_000)

export const daysRemaining = (deadline: Deadline, now: Date = new Date()) => daysBetween(dateIn(deadline.tz, now), deadline.date)

export type DueTone = 'overdue' | 'soon' | 'near' | 'ok'

/** Short badge for a deadline: "Overdue", "Due today", "Due tomorrow", "Due in 5 days". */
export function dueLabel(days: number): { label: string; tone: DueTone } {
  if (days < 0) return { label: days === -1 ? 'Overdue by 1 day' : `Overdue by ${-days} days`, tone: 'overdue' }
  if (days === 0) return { label: 'Due today', tone: 'soon' }
  if (days === 1) return { label: 'Due tomorrow', tone: 'soon' }
  if (days <= 7) return { label: `Due in ${days} days`, tone: 'near' }
  return { label: `${days} days remaining`, tone: 'ok' }
}

/** Rush level that matches a lead time: ≤3 days express, <7 days week, else standard. */
export function rushForDays(days: number): RushLevel {
  if (days <= 3) return 'express'
  if (days < 7) return 'week'
  return 'standard'
}

/** Warning when the chosen Rush does not match the deadline (never changes anything itself). */
export function rushMismatch(rush: RushLevel, days: number | undefined): string | null {
  if (days === undefined) return rush === 'standard' ? null : 'Rush selezionato ma nessuna deadline impostata.'
  if (days < 0) return 'La deadline è già passata.'
  const fit = rushForDays(days)
  if (fit === rush) return null
  if (rush === 'standard') return `Mancano ${days} giorni: valuta un Rush (${fit === 'express' ? '1–3 days' : 'less than 1 week'}).`
  if (fit === 'standard') return `Mancano ${days} giorni: con questa deadline non serve un Rush.`
  return rush === 'week'
    ? `Mancano ${days} giorni: corrisponde a Rush 1–3 days.`
    : `Mancano ${days} giorni: corrisponde a Rush less than 1 week.`
}

export function formatDateLong(date: string, locale = 'it-IT'): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(toUTC(date)),
  )
}

export function formatClock(tz: string, now: Date = new Date(), locale = 'it-IT') {
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(now)
  } catch {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(now)
  }
}

/** "GMT+1" style offset label of a timezone at `now`. */
export function tzOffsetLabel(tz: string, now: Date = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' })
      .formatToParts(now)
      .find((p) => p.type === 'timeZoneName')
    return part?.value ?? tz
  } catch {
    return tz
  }
}

export function listTimeZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] }
  try {
    const all = intl.supportedValuesOf?.('timeZone')
    if (all?.length) return all
  } catch {
    /* older Safari */
  }
  return ['UTC', 'Europe/Rome', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Asia/Tokyo']
}

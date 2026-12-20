import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { locale, useT } from '@/i18n'
import { getArtistProfile } from '@/db/settings'

function makeFormatters(timeZone: string | undefined) {
  const build = (tz: string | undefined) => ({
    time: new Intl.DateTimeFormat(locale(), { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }),
    date: new Intl.DateTimeFormat(locale(), { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' }),
  })
  try {
    return build(timeZone)
  } catch {
    return build(undefined) // invalid IANA zone → browser zone
  }
}

/** "dom 20 dic" (no punctuation). */
function formatDate(fmt: Intl.DateTimeFormat, d: Date) {
  const parts = fmt.formatToParts(d)
  const get = (k: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === k)?.value.replace('.', '') ?? ''
  return `${get('weekday')} ${get('day')} ${get('month')}`.trim()
}

/** Glanceable clock in the artist's profile time zone (no zone label). */
export function Clock() {
  const { t, lang } = useT()
  const tz = useLiveQuery(() => getArtistProfile().then((p) => p.timezone), [])
  // lang: the formatters read the current locale
  const fmt = useMemo(() => makeFormatters(tz), [tz, lang])
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 20_000)
    return () => window.clearInterval(id)
  }, [])
  const time = fmt.time.format(now)
  const date = formatDate(fmt.date, now)
  return (
    <div className="flex flex-col items-end leading-none tabular-nums select-none" aria-label={t('app.clock.aria', { time, date })} role="timer">
      <span className="text-base font-bold text-ink">{time}</span>
      <span className="mt-0.5 text-[11px] font-semibold text-ink-soft">{date}</span>
    </div>
  )
}

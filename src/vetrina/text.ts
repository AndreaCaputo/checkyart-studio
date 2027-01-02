import { en, it } from '@/i18n/dict/site'

export type SiteLang = 'it' | 'en'
export type SiteKey = keyof typeof it
const DICTS: Record<SiteLang, Record<SiteKey, string>> = { it, en }
const LOCALES: Record<SiteLang, string> = { it: 'it-IT', en: 'en-GB' }

/** Texts and formats of the public site in one language. */
export function siteText(lang: SiteLang) {
  const loc = LOCALES[lang]
  const t = (key: SiteKey, params: Record<string, string | number> = {}) =>
    DICTS[lang][key].replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
  return {
    t,
    euro: (n: number) => new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n),
    /** The time now in another time zone; empty when the zone is unknown. */
    clock: (timeZone: string, now: Date) => {
      try {
        return new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', timeZone }).format(now)
      } catch {
        return ''
      }
    },
    /** From "YYYY-MM-DD" or a local "YYYY-MM-DDTHH:mm". */
    day: (d: string, time = false) => {
      const at = new Date(d.length === 10 ? `${d}T00:00:00Z` : `${d}:00Z`)
      if (Number.isNaN(at.getTime())) return d
      return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', ...(time ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }), timeZone: 'UTC' }).format(at)
    },
  }
}
export type SiteText = ReturnType<typeof siteText>

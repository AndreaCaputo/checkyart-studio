/** Typed app settings stored in the `settings` table. */
import { db, type CheckyartDB } from './db'
import { DEFAULT_PRICING_RULES, STUDIO_STATUSES, type ArtistProfile, type PricingRules, type StudioStatus } from './types'
import { isLang, setLang, type Lang } from '@/i18n'

export const browserTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export const defaultArtistProfile = (): ArtistProfile => ({
  name: 'Checkyart',
  timezone: browserTimeZone(),
  bio: '',
  links: [],
  studioStatus: 'open',
})

async function getSetting<T>(key: string, fallback: T, database: CheckyartDB = db): Promise<T> {
  const row = await database.settings.get(key)
  return row ? ({ ...fallback, ...(row.value as object) } as T) : fallback
}

/** Stored values are merged over defaults, so profiles saved by older versions gain new fields. */
export async function getArtistProfile(database: CheckyartDB = db): Promise<ArtistProfile> {
  const p = await getSetting('artistProfile', defaultArtistProfile(), database)
  return STUDIO_STATUSES.includes(p.studioStatus) ? p : { ...p, studioStatus: 'open' }
}
export const setArtistProfile = (value: ArtistProfile, database: CheckyartDB = db) =>
  database.settings.put({ key: 'artistProfile', value })

/** Surcharges applied to NEW orders (each order keeps its own snapshot). */
export async function getPricingRules(database: CheckyartDB = db): Promise<PricingRules> {
  const r = await getSetting('pricingRules', DEFAULT_PRICING_RULES, database)
  return { ...r, rushPct: { ...DEFAULT_PRICING_RULES.rushPct, ...r.rushPct } }
}
export const setPricingRules = (value: PricingRules, database: CheckyartDB = db) =>
  database.settings.put({ key: 'pricingRules', value })

/** Read-then-merge so other profile fields are never lost. */
export async function setStudioStatus(status: StudioStatus, database: CheckyartDB = db) {
  const current = await getArtistProfile(database)
  await setArtistProfile({ ...current, studioStatus: status }, database)
}

/** UI language (key `language`). Default Italian. */
export async function getLanguage(database: CheckyartDB = db): Promise<Lang> {
  const row = await database.settings.get('language')
  return isLang(row?.value) ? row.value : 'it'
}
/** Saves the choice and switches the UI live. */
export async function setLanguage(lang: Lang, database: CheckyartDB = db) {
  await database.settings.put({ key: 'language', value: lang })
  setLang(lang)
}

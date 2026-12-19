/** Typed app settings stored in the `settings` table. */
import { db, type CheckyartDB } from './db'
import { DEFAULT_PRICING_RULES, type ArtistProfile, type PricingRules } from './types'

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
})

async function getSetting<T>(key: string, fallback: T, database: CheckyartDB = db): Promise<T> {
  const row = await database.settings.get(key)
  return row ? ({ ...fallback, ...(row.value as object) } as T) : fallback
}

export const getArtistProfile = (database: CheckyartDB = db) => getSetting('artistProfile', defaultArtistProfile(), database)
export const setArtistProfile = (value: ArtistProfile, database: CheckyartDB = db) =>
  database.settings.put({ key: 'artistProfile', value })

/** Surcharges applied to NEW orders (each order keeps its own snapshot). */
export async function getPricingRules(database: CheckyartDB = db): Promise<PricingRules> {
  const r = await getSetting('pricingRules', DEFAULT_PRICING_RULES, database)
  return { ...r, rushPct: { ...DEFAULT_PRICING_RULES.rushPct, ...r.rushPct } }
}
export const setPricingRules = (value: PricingRules, database: CheckyartDB = db) =>
  database.settings.put({ key: 'pricingRules', value })

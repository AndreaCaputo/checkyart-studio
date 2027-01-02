/** Typed app settings stored in the `settings` table. */
import { db, type CheckyartDB } from './db'
import { DEFAULT_PRICING_RULES, STUDIO_STATUSES, type ArtistProfile, type PricingRules, type StudioStatus } from './types'
import type { BackupState } from '@/lib/backupReminder'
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

/** Changes only some fields, reading the rest inside the write. */
export const patchArtistProfile = (patch: Partial<ArtistProfile>, database: CheckyartDB = db) =>
  database.transaction('rw', database.settings, async () => {
    await setArtistProfile({ ...(await getArtistProfile(database)), ...patch }, database)
  })

/** Surcharges applied to NEW orders (each order keeps its own snapshot). */
export async function getPricingRules(database: CheckyartDB = db): Promise<PricingRules> {
  const r = await getSetting('pricingRules', DEFAULT_PRICING_RULES, database)
  return { ...r, rushPct: { ...DEFAULT_PRICING_RULES.rushPct, ...r.rushPct } }
}
export const setPricingRules = (value: PricingRules, database: CheckyartDB = db) =>
  database.settings.put({ key: 'pricingRules', value })

/** Read-then-merge so other profile fields are never lost. */
export async function setStudioStatus(status: StudioStatus, database: CheckyartDB = db) {
  await patchArtistProfile({ studioStatus: status }, database)
}

/* ---------------- Backup reminder ---------------- */

export const LAST_BACKUP_KEY = 'lastBackup'
const SNOOZE_KEY = 'backupSnooze'

const readAt = async (key: string, database: CheckyartDB) => {
  const v = (await database.settings.get(key))?.value as { at?: unknown } | undefined
  return typeof v?.at === 'string' ? v.at : undefined
}
export const getLastBackup = (database: CheckyartDB = db) => readAt(LAST_BACKUP_KEY, database)
export const setLastBackup = (at: string, database: CheckyartDB = db) => database.settings.put({ key: LAST_BACKUP_KEY, value: { at } })
export const snoozeBackup = (until: string, database: CheckyartDB = db) => database.settings.put({ key: SNOOZE_KEY, value: { at: until } })

/** Everything the reminder needs; `changed` is the newest edit to the artist's own data. */
export async function getBackupState(database: CheckyartDB = db): Promise<BackupState> {
  const tables = ['clients', 'catalogItems', 'services', 'orders', 'templates', 'sliceSets', 'palettes', 'portfolio'] as const
  let changed: string | undefined
  for (const name of tables)
    await database.table(name).each((r: { updatedAt?: string }) => {
      if (r.updatedAt && (!changed || r.updatedAt > changed)) changed = r.updatedAt
    })
  return { last: await getLastBackup(database), changed, snoozedUntil: await readAt(SNOOZE_KEY, database) }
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

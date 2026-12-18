/** Persistence of the export naming patterns in `db.settings` (key 'exportNaming'). */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import { DEFAULT_NAMING, type NamingSettings } from './naming'

export const NAMING_SETTING_KEY = 'exportNaming'

export function mergeNaming(value: unknown): NamingSettings {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<NamingSettings>
  return {
    emote: typeof v.emote === 'string' && v.emote.trim() ? v.emote : DEFAULT_NAMING.emote,
    badge: typeof v.badge === 'string' && v.badge.trim() ? v.badge : DEFAULT_NAMING.badge,
  }
}

export async function loadNaming(): Promise<NamingSettings> {
  return mergeNaming((await db.settings.get(NAMING_SETTING_KEY))?.value)
}

export async function saveNaming(value: NamingSettings): Promise<void> {
  await db.settings.put({ key: NAMING_SETTING_KEY, value })
}

export async function resetNaming(): Promise<void> {
  await db.settings.delete(NAMING_SETTING_KEY)
}

/** Live naming settings (undefined while loading). */
export function useNaming(): NamingSettings | undefined {
  return useLiveQuery(loadNaming, [])
}

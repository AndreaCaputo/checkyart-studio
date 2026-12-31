/**
 * Colour themes. The colours themselves live in src/index.css ([data-theme='…'] blocks);
 * this file only knows their ids, labels and how to apply/store the choice.
 *
 * Source of truth: Dexie `settings` row `theme` ({ id }), so it travels with backups.
 * localStorage mirrors it so the inline script in index.html can apply it before first paint.
 */
import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type CheckyartDB } from '@/db/db'
import { DEFAULT_THEME, isThemeId, themeInfo, type ThemeId } from '@/lib/themes'

export { DEFAULT_THEME, THEMES, THEME_IDS, isThemeId, themeInfo, type ThemeId, type ThemeInfo } from '@/lib/themes'

/** Must match the key read by the inline script in index.html. */
export const THEME_STORAGE_KEY = 'checkyart.theme'

/** Reads `{ id }`; anything else (missing, old shape, unknown id) → default. */
export function parseStoredTheme(value: unknown): ThemeId {
  const id = value && typeof value === 'object' ? (value as { id?: unknown }).id : undefined
  return isThemeId(id) ? id : DEFAULT_THEME
}

export async function getTheme(database: CheckyartDB = db): Promise<ThemeId> {
  return parseStoredTheme((await database.settings.get('theme'))?.value)
}

export async function setTheme(id: ThemeId, database: CheckyartDB = db): Promise<void> {
  applyTheme(id)
  await database.settings.put({ key: 'theme', value: { id } })
}

/** Sets data-theme on <html>, the meta theme-color and the localStorage mirror. */
export function applyTheme(id: ThemeId): void {
  const info = themeInfo(id)
  const root = document.documentElement
  root.dataset.theme = id
  root.style.colorScheme = info.dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', info.metaColor)
  try {
    localStorage.setItem(THEME_STORAGE_KEY, id)
  } catch {
    /* private mode / storage disabled: theme still applied for this session */
  }
}

/** Keeps the page in step with the stored theme (also after a backup restore or a change in another tab). */
export function useThemeSync(): void {
  const row = useLiveQuery(() => db.settings.get('theme'), [], null)
  useEffect(() => {
    if (row === null) return // still loading: keep what the pre-paint script applied
    applyTheme(parseStoredTheme(row?.value))
  }, [row])
}

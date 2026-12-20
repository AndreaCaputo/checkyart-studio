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

export const THEME_IDS = ['lavanda', 'menta', 'pesca', 'cielo', 'notte'] as const
export type ThemeId = (typeof THEME_IDS)[number]
export const DEFAULT_THEME: ThemeId = 'lavanda'

export interface ThemeInfo {
  id: ThemeId
  label: string
  description: string
  /** Browser/status-bar colour (meta theme-color). */
  metaColor: string
  dark: boolean
}

export const THEMES: ThemeInfo[] = [
  { id: 'lavanda', label: 'Lavanda', description: 'Viola e lavanda, il tema originale', metaColor: '#7564A8', dark: false },
  { id: 'menta', label: 'Menta', description: 'Verde menta, fresco e calmo', metaColor: '#2C7558', dark: false },
  { id: 'pesca', label: 'Pesca', description: 'Pesca e terracotta, caldo', metaColor: '#A8492A', dark: false },
  { id: 'cielo', label: 'Cielo', description: 'Azzurro e blu, pulito', metaColor: '#2F62A5', dark: false },
  { id: 'notte', label: 'Notte', description: 'Tema scuro, riposa gli occhi di sera', metaColor: '#15121D', dark: true },
]

/** Must match the key read by the inline script in index.html. */
export const THEME_STORAGE_KEY = 'checkyart.theme'

export const isThemeId = (v: unknown): v is ThemeId => typeof v === 'string' && (THEME_IDS as readonly string[]).includes(v)

export const themeInfo = (id: ThemeId): ThemeInfo => THEMES.find((t) => t.id === id) ?? THEMES[0]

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

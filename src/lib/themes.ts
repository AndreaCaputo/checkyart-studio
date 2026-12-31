/** The colour themes: ids, names and bar colours. No database here, the public site uses them too. */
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

export const isThemeId = (v: unknown): v is ThemeId => typeof v === 'string' && (THEME_IDS as readonly string[]).includes(v)

export const themeInfo = (id: ThemeId): ThemeInfo => THEMES.find((t) => t.id === id) ?? THEMES[0]

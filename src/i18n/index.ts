/**
 * Tiny i18n layer (no library).
 *
 * - Dictionaries live in `dict/<module>.ts`, each exporting `{ it, en }`; `it.ts` and
 *   `en.ts` merge them. Keys are flat and dotted (`dashboard.todo.empty`).
 * - The current language is a module-level store, so plain logic files (toasts,
 *   validation in db/*) can call `t()` too. React components use `useT()`, which
 *   re-renders on a language change.
 * - Italian is the default and needs no database read, so tests and first paint work.
 * - Params: `{name}` placeholders. Plurals: keys ending in `_one` / `_other`, read with `tp()`.
 */
import { useSyncExternalStore } from 'react'
import { it } from './it'
import { en } from './en'

export type Lang = 'it' | 'en'
export const LANGUAGES: Lang[] = ['it', 'en']
export type TKey = keyof typeof it
type PluralBase = TKey extends infer K ? (K extends `${infer B}_one` ? B : never) : never
export type Params = Record<string, string | number>

const DICTS: Record<Lang, Record<TKey, string>> = { it, en }
const LOCALES: Record<Lang, string> = { it: 'it-IT', en: 'en-GB' }
const STORAGE_KEY = 'checkyart.language'

const initialLang = (): Lang => {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
    return saved === 'en' || saved === 'it' ? saved : 'it'
  } catch {
    return 'it'
  }
}

let current: Lang = initialLang()
const listeners = new Set<() => void>()

export const getLang = (): Lang => current
export const isLang = (v: unknown): v is Lang => v === 'it' || v === 'en'

/** Switch language in memory (persisting is the caller's job: see db/settings `setLanguage`). */
export function setLang(lang: Lang) {
  if (lang === current) return
  current = lang
  try {
    localStorage.setItem(STORAGE_KEY, lang) // first paint of the next visit
  } catch {
    /* private mode */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = lang
  listeners.forEach((l) => l())
}

export function subscribeLang(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** BCP-47 locale for `Intl` display calls: it-IT or en-GB. */
export const locale = (lang: Lang = current) => LOCALES[lang]

const fill = (text: string, params?: Params) =>
  params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text

/** Translate `key` in the current language. Missing keys fall back to Italian, then to the key. */
export function t(key: TKey, params?: Params): string {
  return fill(DICTS[current][key] ?? DICTS.it[key] ?? key, params)
}

/** Translate into a given language, whatever the UI language is (texts meant for a client). */
export const tIn = (lang: Lang, key: TKey, params?: Params): string => fill(DICTS[lang][key] ?? DICTS.it[key] ?? key, params)

/** Plural: picks `${base}_one` when n === 1, else `${base}_other`; `{n}` is filled in. */
export function tp(base: PluralBase, n: number, params?: Params): string {
  return t(`${base}_${n === 1 ? 'one' : 'other'}` as TKey, { n, ...params })
}

/** Current language, re-rendering on change. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang, getLang)
}

/**
 * `const { t, tp, lang, locale } = useT()` — the functions are the global ones; the hook only
 * subscribes the component so it re-renders when the language changes.
 */
export function useT() {
  const lang = useLang()
  return { t, tp, lang, locale: LOCALES[lang] }
}

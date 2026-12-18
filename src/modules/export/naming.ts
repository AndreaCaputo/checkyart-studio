/**
 * Pure file-naming system for exports.
 *
 * Patterns use tokens {client} {name} {code} {size} {platform} {tier} {index}.
 * - Token VALUES have spaces removed ("Luna Vtuber" → "LunaVtuber"); underscores only
 *   come from the pattern itself, so naming stays consistent.
 * - An empty token (e.g. {size} when the platform has a single size) collapses the
 *   surrounding separators: "{client}_Badge_{tier}_{size}" → "Luna_Badge_Level1".
 * - Results are sanitized for Windows and de-duplicated case-insensitively (_2, _3…).
 */

export interface NamingSettings {
  /** Pattern for emotes (no extension). */
  emote: string
  /** Pattern for badges (no extension). */
  badge: string
}

export const DEFAULT_NAMING: NamingSettings = {
  emote: '{client}_{name}_{size}',
  badge: '{client}_Badge_{tier}_{size}',
}

export const NAMING_TOKENS = ['client', 'name', 'code', 'size', 'platform', 'tier', 'index'] as const
export type NamingToken = (typeof NAMING_TOKENS)[number]
export type TokenValues = Partial<Record<NamingToken, string | number>>

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i
// eslint-disable-next-line no-control-regex
const INVALID_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g

/** Clean a single token value: no spaces, no path/reserved characters. */
export function cleanToken(v: string | number | undefined): string {
  return String(v ?? '')
    .normalize('NFC')
    .replace(INVALID_CHARS, '')
    .replace(/\s+/g, '')
}

/** Make a file/folder name safe on Windows (and everywhere else). */
export function sanitizeFileName(name: string, fallback = 'file'): string {
  const m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(name.trim()) as RegExpExecArray
  const ext = m[2] ?? ''
  let stem = (m[1] ?? '')
    .replace(INVALID_CHARS, '')
    .replace(/[.\s]+$/g, '')
    .replace(/^[.\s]+/g, '')
    .replace(/\s+/g, '_')
  if (!stem) stem = fallback
  // Reserved device names are invalid even with an extension (CON.png).
  if (RESERVED.test(stem.split('.')[0])) stem = `_${stem}`
  return (stem + ext).slice(0, 180)
}

/** Render a pattern (without extension) into a sanitized stem. */
export function renderPattern(pattern: string, values: TokenValues): string {
  const out = pattern.replace(/\{(\w+)\}/g, (whole, key: string) =>
    (NAMING_TOKENS as readonly string[]).includes(key) ? cleanToken(values[key as NamingToken]) : whole,
  )
  const collapsed = out
    .replace(/[{}]/g, '')
    .replace(/([_\-.])[_\-.]+/g, '$1') // "__", "_-" from empty tokens
    .replace(/^[_\-. ]+|[_\-. ]+$/g, '')
  return sanitizeFileName(collapsed, 'asset')
}

/** Default tier label of the n-th badge (1-based): "Level1". */
export function defaultTier(n: number): string {
  return `Level${n}`
}

/** Two-digit index ("01") used for {index}. */
export function formatIndex(i: number): string {
  return String(i).padStart(2, '0')
}

/**
 * Keeps names unique inside a ZIP (case-insensitive, as on Windows).
 * `take(path)` returns the path itself or a suffixed variant: Eating_112_2.png.
 */
export class NameDeduper {
  private used = new Set<string>()
  take(path: string): string {
    const dot = path.lastIndexOf('.')
    const slash = path.lastIndexOf('/')
    const hasExt = dot > slash + 1
    const base = hasExt ? path.slice(0, dot) : path
    const ext = hasExt ? path.slice(dot) : ''
    let candidate = path
    let n = 2
    while (this.used.has(candidate.toLowerCase())) candidate = `${base}_${n++}${ext}`
    this.used.add(candidate.toLowerCase())
    return candidate
  }
}

/** De-duplicate a list of names (order preserved). */
export function dedupeNames(names: string[]): string[] {
  const d = new NameDeduper()
  return names.map((n) => d.take(n))
}

/** Basic validation for the pattern editor. */
export function validatePattern(pattern: string): string | undefined {
  if (!pattern.trim()) return 'Il pattern non può essere vuoto.'
  const unknown = [...pattern.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((k) => !(NAMING_TOKENS as readonly string[]).includes(k))
  if (unknown.length) return `Token sconosciuti: ${unknown.map((u) => `{${u}}`).join(', ')}`
  if (!/\{(name|code|tier|index)\}/.test(pattern)) return 'Aggiungi almeno {name}, {code}, {tier} o {index} per distinguere i file.'
  return undefined
}

import { t } from '@/i18n'
/** Pure helpers for names, prices, prefixes and code previews. */

/** "summer_emote-01.final.PNG" → "Summer emote 01 final". The file name is only a suggestion, never an identifier. */
export function cleanFilename(filename: string): string {
  const base = filename.replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{1,5}$/i, '')
  const cleaned = base
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return t('catalog.naming.untitled')
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

/** Optional non-negative price ("12,5" → 12.5); empty or invalid → undefined. */
export function parsePrice(input: string): number | undefined {
  const t = input.trim().replace(/\s|€/g, '').replace(',', '.')
  if (!t) return undefined
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined
}

/** True when the field is empty or a valid price. */
export const isPriceInput = (input: string) => !input.trim() || parsePrice(input) !== undefined

/** Optional positive integer (slots); empty → undefined, invalid → NaN. */
export function parseSlots(input: string): number | undefined {
  const t = input.trim()
  if (!t) return undefined
  const n = Number(t)
  return Number.isInteger(n) && n > 0 ? n : NaN
}

/** Keep only letters, uppercase, max 6 (the prefix rule is 2–6 letters A–Z). */
export function sanitizePrefix(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 6)
}

/**
 * Suggest a 3-letter prefix from a service name: "YCH Summer" → "YSU",
 * "Cute Badges" → "CBA", "Halloween" → "HAL".
 */
export function suggestPrefix(name: string): string {
  const words = name
    .normalize('NFD')
    .replace(/[^A-Za-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.toUpperCase())
  if (!words.length) return ''
  if (words.length === 1) return words[0].slice(0, 3)
  const [first, second] = words
  const out = first[0] + second.slice(0, 2)
  return out.length >= 2 ? out : (first + second).slice(0, 3)
}

const CODE_PAD = 3

/**
 * Expected codes for `count` new assets, given the peeked next code (e.g. YSU004).
 * The real codes are reserved only on save (and may skip numbers already in use).
 */
export function previewCodes(peek: string | undefined, prefix: string, count: number): string[] {
  if (!peek || !prefix || count <= 0) return []
  const m = /(\d+)$/.exec(peek)
  const start = m ? Number(m[1]) : 1
  return Array.from({ length: count }, (_, i) => `${prefix}${String(start + i).padStart(CODE_PAD, '0')}`)
}

/** "€12" / "€12.50"; undefined → fallback. */
export function formatPrice(n: number | undefined, fallback = '—'): string {
  if (n === undefined) return fallback
  return `€${Number.isInteger(n) ? n : n.toFixed(2)}`
}

/** Starting price as VGen shows it: "From €10.00". */
export const fromPrice = (n: number | undefined): string | undefined => (n === undefined ? undefined : `From €${n.toFixed(2)}`)

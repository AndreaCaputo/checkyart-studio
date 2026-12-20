import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_THEME, THEME_IDS, parseStoredTheme } from './theme'

/** Reads the colour tokens straight from index.css, so the test checks what ships. */
const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8')

function colors(block: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of block.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)) out[m[1]] = m[2].toLowerCase()
  return out
}

const defaults = colors(css.match(/@theme\s*{([\s\S]*?)\n}/)![1])
const blockOf = (id: string) => {
  const m = css.match(new RegExp(`\\[data-theme='${id}'\\]\\s*{([\\s\\S]*?)}`))
  return m ? colors(m[1]) : null
}
const resolved = (id: string) => ({ ...defaults, ...blockOf(id) })

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** [text, background] pairs that carry text somewhere in the UI → WCAG AA (4.5:1). */
const TEXT_PAIRS: [string, string][] = [
  ['ink', 'canvas'],
  ['ink', 'surface'],
  ['ink', 'lavender'],
  ['ink', 'lavender-light'],
  ['ink-soft', 'canvas'],
  ['ink-soft', 'surface'],
  ['ink-soft', 'lavender-light'],
  ['deep-purple', 'surface'],
  ['deep-purple', 'canvas'],
  ['deep-purple', 'lavender'],
  ['deep-purple', 'lavender-light'],
  ['on-accent', 'deep-purple'],
  ['on-accent', 'deep-purple-dark'],
  ['surface', 'ink'], // e.g. "Archived" badge: surface text on ink/70
  // status colours (overdue = rose, today = butter, rush = peach, done = mint)
  ...(['rose', 'peach', 'butter', 'mint', 'sky'] as const).flatMap((t): [string, string][] => [
    [`${t}-ink`, t],
    [`${t}-ink`, 'surface'],
    [`${t}-ink`, 'canvas'],
  ]),
]

describe('colour themes', () => {
  it('every theme has a CSS block that only sets known tokens', () => {
    for (const id of THEME_IDS) {
      const block = blockOf(id)
      expect(block, id).not.toBeNull()
      for (const key of Object.keys(block!)) expect(defaults, `${id}: --color-${key}`).toHaveProperty(key)
    }
  })

  it('the default theme block and the light shared block match the @theme defaults', () => {
    for (const [k, v] of Object.entries(blockOf(DEFAULT_THEME)!)) expect(v, k).toBe(defaults[k])
    const shared = colors(css.match(/theme:light-shared \*\/\s*[^{]*{([\s\S]*?)}/)![1])
    expect(Object.keys(shared).length).toBeGreaterThan(5)
    for (const [k, v] of Object.entries(shared)) expect(v, k).toBe(defaults[k])
  })

  it.each(THEME_IDS)('%s meets WCAG AA for text', (id) => {
    const t = resolved(id)
    const failures = TEXT_PAIRS.map(([fg, bg]) => ({ pair: `${fg} on ${bg}`, ratio: contrast(t[fg], t[bg]) }))
      .filter((p) => p.ratio < 4.5)
      .map((p) => `${p.pair}: ${p.ratio.toFixed(2)}`)
    expect(failures).toEqual([])
  })

  it.each(THEME_IDS)('%s keeps status dots distinct from the surface (≥3:1)', (id) => {
    const t = resolved(id)
    for (const s of ['rose-ink', 'butter-ink', 'peach-ink']) expect(contrast(t[s], t.surface), s).toBeGreaterThanOrEqual(3)
  })

  it('reads stored values defensively', () => {
    expect(parseStoredTheme({ id: 'menta' })).toBe('menta')
    expect(parseStoredTheme('menta')).toBe(DEFAULT_THEME)
    expect(parseStoredTheme({ id: 'nope' })).toBe(DEFAULT_THEME)
    expect(parseStoredTheme(undefined)).toBe(DEFAULT_THEME)
  })
})

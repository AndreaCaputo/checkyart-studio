import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { afterEach, describe, expect, it as test } from 'vitest'
import { it } from './it'
import { en } from './en'
import { getLang, locale, setLang, t, tp } from './index'

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('dictionaries', () => {
  test('Italian and English have exactly the same keys', () => {
    const itKeys = Object.keys(it).sort()
    const enKeys = Object.keys(en).sort()
    expect(enKeys.filter((k) => !itKeys.includes(k))).toEqual([])
    expect(itKeys.filter((k) => !enKeys.includes(k))).toEqual([])
  })

  test('no empty translations and the same {placeholders} in both languages', () => {
    const it2 = it as Record<string, string>
    const en2 = en as Record<string, string>
    const bad = Object.keys(it2).filter(
      (k) => !it2[k]?.trim() || !en2[k]?.trim() || placeholders(it2[k]).join() !== placeholders(en2[k]).join(),
    )
    expect(bad).toEqual([])
  })

  test('plural keys come in _one/_other pairs', () => {
    const keys = Object.keys(it)
    const lonely = keys.filter(
      (k) => (k.endsWith('_one') && !keys.includes(k.replace(/_one$/, '_other'))) || (k.endsWith('_other') && !keys.includes(k.replace(/_other$/, '_one'))),
    )
    expect(lonely).toEqual([])
  })
})

describe('t()', () => {
  afterEach(() => setLang('it'))

  test('defaults to Italian and switches live', () => {
    expect(getLang()).toBe('it')
    expect(locale()).toBe('it-IT')
    setLang('en')
    expect(locale()).toBe('en-GB')
  })

  test('fills params and picks plurals', () => {
    const sample = Object.keys(it).find((k) => k.endsWith('_one'))
    if (!sample) return
    const base = sample.replace(/_one$/, '') as Parameters<typeof tp>[0]
    expect(tp(base, 1)).toBe(t(sample as keyof typeof it, { n: 1 }))
  })
})

/**
 * Flags Italian text still hard-coded in source files (it should come from the dictionaries).
 * Heuristic: string literals and JSX text that contain accented letters or common Italian
 * words. A line (or the line above it) marked `i18n-ignore` is skipped: use it for data
 * that must not be translated (codes, sample names, parsing tricks).
 */
const SRC = join(__dirname, '..')
const SKIP_DIRS = ['i18n', 'test']
const ITALIAN =
  /[àèéìòùÀÈÉÌÒÙ’]|\b(nessun[oa]?|della|delle|dello|degli|dell|salva|salvato|elimina|eliminare|annulla|seleziona|aggiungi|modifica|questo|questa|giorni|giorno|sono|alla|nella|nel|anche|ancora|tutti|tutte|ogni|clienti|cliente|ordine|ordini|servizio|servizi|impostazioni|caricamento|errore|scegli|crea|apri|chiudi|indietro|avanti|nuovo|nuova|oggi|domani|ieri|scadenza|mancano|valuta|carica|immagine|immagini|riprova|copiato|esporta|importa|ripristina|nome|prezzo|totale|chiuso|aperto|cerca|vuoto|vuota|attesa|lavorazione|consegnat[oa]|completat[oa]|non|con|una|uno)\b/i

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return SKIP_DIRS.includes(name) ? [] : files(p)
    if (!/\.(ts|tsx)$/.test(name) || name === 'changelog.ts' || /\.test\.tsx?$|testFixtures|\.d\.ts$/.test(name)) return []
    return [p]
  })
}

function suspects(source: string): { line: number; text: string }[] {
  const lines = source.split(/\r?\n/)
  const out: { line: number; text: string }[] = []
  let inBlock = false
  lines.forEach((raw, i) => {
    let line = raw
    if (inBlock) {
      const end = line.indexOf('*/')
      if (end < 0) return
      line = line.slice(end + 2)
      inBlock = false
    }
    line = line.replace(/\/\*.*?\*\//g, '')
    const open = line.indexOf('/*')
    if (open >= 0) {
      inBlock = true
      line = line.slice(0, open)
    }
    line = line.replace(/(^|[\s;{}(),])\/\/.*$/, '$1') // line comments (not "https://")
    if (/i18n-ignore/.test(raw) || /i18n-ignore/.test(lines[i - 1] ?? '')) return
    if (/^\s*import\s/.test(line)) return
    const pieces = [
      ...line.matchAll(/'((?:[^'\\]|\\.)*)'/g),
      ...line.matchAll(/"((?:[^"\\]|\\.)*)"/g),
      ...line.matchAll(/`((?:[^`\\]|\\.)*)`/g),
      ...line.matchAll(/>([^<>{}]*[A-Za-zÀ-ÿ][^<>{}]*)</g),
      ...(/^\s*[^<>{}=;()'"`]*[A-Za-zÀ-ÿ]{3,}[^<>{}=;()'"`]*$/.test(line) && /^\s+[A-ZÀ-Ýa-zà-ÿ]/.test(line) && !/[;:,]\s*$/.test(line)
        ? [[line, line.trim()]]
        : []),
    ].map((m) => m[1])
    const hit = pieces.find((p) => ITALIAN.test(p))
    if (hit) out.push({ line: i + 1, text: hit.trim().slice(0, 80) })
  })
  return out
}

describe('no hard-coded Italian', () => {
  test('source files take user-visible text from the dictionaries', () => {
    const found = files(SRC).flatMap((f) =>
      suspects(readFileSync(f, 'utf8')).map((s) => `${relative(SRC, f).replace(/\\/g, '/')}:${s.line}  ${s.text}`),
    )
    expect(found).toEqual([])
  })
})

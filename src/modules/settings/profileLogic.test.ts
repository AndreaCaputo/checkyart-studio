import { describe, expect, it } from 'vitest'
import { DEFAULT_CODE_PREFIXES, DEFAULT_PRICING_RULES } from '@/db/types'
import { cleanLinks, cleanSections, isValidUrl, validateCodes, validatePricing, validateProfile } from './profileLogic'

describe('profile', () => {
  it('validates urls, accepting missing scheme', () => {
    expect(isValidUrl('twitch.tv/checkyart')).toBe(true)
    expect(isValidUrl('https://vgen.co/x')).toBe(true)
    expect(isValidUrl('ciao')).toBe(false)
    expect(isValidUrl('javascript:alert(1)')).toBe(false)
  })
  it('cleans links: drops empty rows, adds scheme and fallback label', () => {
    expect(cleanLinks([{ label: '', url: '' }, { label: ' ', url: 'www.instagram.com/a ' }])).toEqual([
      { label: 'instagram.com', url: 'https://www.instagram.com/a' },
    ])
  })
  it('requires a name and valid link urls', () => {
    const e = validateProfile({ name: ' ', timezone: 'UTC', bio: '', links: [{ label: 'X', url: 'nope' }, { label: '', url: '' }], studioStatus: 'open' })
    expect(e.name).toBeTruthy()
    expect(e.links).toEqual({ 0: 'URL non valido.' })
  })
  it('stores no "About me" when nothing is written', () => {
    expect([cleanSections(undefined), cleanSections([]), cleanSections([{ title: ' ', text: '' }])]).toEqual([undefined, undefined, undefined])
    expect(cleanSections([{ title: ' a ', text: '' }, { title: '', text: '' }])).toEqual([{ title: 'a', text: '' }])
  })
  it('accepts no email or a whole one', () => {
    const email = (x?: string) => validateProfile({ name: 'a', timezone: 'UTC', bio: '', links: [], studioStatus: 'open', email: x }).email
    expect([email(), email(' a@b.it ')]).toEqual([undefined, undefined])
    expect(email('a@b')).toBeTruthy()
    expect(email('a@b.it, c@d.it')).toBeTruthy()
  })
})

describe('code prefixes', () => {
  const catalog = (patch: object) => ({ ...DEFAULT_CODE_PREFIXES, catalog: { ...DEFAULT_CODE_PREFIXES.catalog, ...patch } })
  it('accepts the defaults, with one letter for regular assets', () => {
    expect(DEFAULT_CODE_PREFIXES.catalog.custom).toBe('A')
    expect(validateCodes(DEFAULT_CODE_PREFIXES, [])).toBeNull()
  })
  it('refuses empty, non-letter and already used prefixes', () => {
    expect(validateCodes(catalog({ custom: '' }), [])).toBeTruthy()
    expect(validateCodes(catalog({ badge: 'B1' }), [])).toBeTruthy()
    expect(validateCodes(catalog({ custom: 'YSU' }), [{ prefix: 'YSU', status: 'open', name: 'Summer' }])).toContain('Summer')
    expect(validateCodes(catalog({ custom: 'YSU' }), [{ prefix: 'YSU', status: 'archived', name: 'Summer' }])).toBeNull()
  })
})

describe('pricing rules', () => {
  it('accepts defaults, rejects negatives and blanks', () => {
    expect(validatePricing(DEFAULT_PRICING_RULES)).toBeNull()
    expect(validatePricing({ ...DEFAULT_PRICING_RULES, ndaFee: -1 })).toBeTruthy()
    expect(validatePricing({ ...DEFAULT_PRICING_RULES, rushPct: { week: NaN, express: 100 } })).toBeTruthy()
  })
})

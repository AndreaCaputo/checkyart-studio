import { describe, expect, it } from 'vitest'
import { cleanFilename, formatPrice, parsePrice, parseSlots, previewCodes, sanitizePrefix, suggestPrefix } from './naming'

describe('cleanFilename', () => {
  it('cleans separators, path and extension', () => {
    expect(cleanFilename('summer_emote-01.final.PNG')).toBe('Summer emote 01 final')
    expect(cleanFilename('C:\\a\\b\\hello__world.webp')).toBe('Hello world')
  })
  it('falls back', () => expect(cleanFilename('___.png')).toBe('Untitled'))
})

describe('parsePrice / parseSlots', () => {
  it('price', () => {
    expect(parsePrice('12,5')).toBe(12.5)
    expect(parsePrice('€ 20')).toBe(20)
    expect(parsePrice('')).toBeUndefined()
    expect(parsePrice('abc')).toBeUndefined()
    expect(parsePrice('-3')).toBeUndefined()
  })
  it('slots', () => {
    expect(parseSlots('')).toBeUndefined()
    expect(parseSlots('5')).toBe(5)
    expect(parseSlots('0')).toBeNaN()
    expect(parseSlots('2.5')).toBeNaN()
  })
})

describe('prefix', () => {
  it('sanitizes', () => expect(sanitizePrefix('ysù-1 abcdef')).toBe('YSUABC'))
  it('suggests', () => {
    expect(suggestPrefix('YCH Summer')).toBe('YSU')
    expect(suggestPrefix('Halloween')).toBe('HAL')
    expect(suggestPrefix('Cute badges 2026')).toBe('CBA')
    expect(suggestPrefix('')).toBe('')
  })
})

describe('previewCodes', () => {
  it('continues from the peeked code', () => expect(previewCodes('YSU004', 'YSU', 3)).toEqual(['YSU004', 'YSU005', 'YSU006']))
  it('empty cases', () => {
    expect(previewCodes(undefined, 'YSU', 2)).toEqual([])
    expect(previewCodes('YSU001', 'YSU', 0)).toEqual([])
  })
})

describe('formatPrice', () => {
  it('formats', () => {
    expect(formatPrice(12)).toBe('€12')
    expect(formatPrice(12.5)).toBe('€12.50')
    expect(formatPrice(undefined, '-')).toBe('-')
  })
})

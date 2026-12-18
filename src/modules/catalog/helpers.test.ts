import { describe, expect, it } from 'vitest'
import type { CatalogItem } from '@/db/types'
import { allTags, cleanFilename, filterCatalog, moveItem, parsePrice, parseTags, toggleId } from './helpers'

const mk = (p: Partial<CatalogItem>): CatalogItem => ({
  id: p.id ?? 'x', schemaVersion: 1, createdAt: p.createdAt ?? '2026-01-01', updatedAt: '',
  code: 'YSU001', category: 'ych', name: 'Name', description: '', tags: [], status: 'active', ...p,
})

describe('cleanFilename', () => {
  it('cleans separators and extension', () => {
    expect(cleanFilename('summer_emote-01.final.PNG')).toBe('Summer emote 01 final')
    expect(cleanFilename('C:\\a\\b\\hello__world.webp')).toBe('Hello world')
  })
  it('falls back', () => expect(cleanFilename('___.png')).toBe('Untitled'))
})

describe('parse', () => {
  it('tags', () => expect(parseTags('Cute, #cat; cute ,  ')).toEqual(['cute', 'cat']))
  it('price', () => {
    expect(parsePrice('12,5')).toBe(12.5)
    expect(parsePrice('')).toBeUndefined()
    expect(parsePrice('abc')).toBeUndefined()
  })
})

describe('filterCatalog', () => {
  const items = [
    mk({ id: '1', name: 'Happy Cat', tags: ['cat'], createdAt: '2026-01-02' }),
    mk({ id: '2', name: 'Sad Dog', code: 'CST002', category: 'custom', description: 'blue', tags: ['dog'] }),
    mk({ id: '3', name: 'Old', status: 'archived', tags: ['cat'] }),
  ]
  it('defaults to active', () => expect(filterCatalog(items, {}).map((i) => i.id)).toEqual(['1', '2']))
  it('status all', () => expect(filterCatalog(items, { status: 'all' })).toHaveLength(3))
  it('archived', () => expect(filterCatalog(items, { status: 'archived' }).map((i) => i.id)).toEqual(['3']))
  it('category + tag', () => expect(filterCatalog(items, { category: 'ych', tag: 'cat' }).map((i) => i.id)).toEqual(['1']))
  it('search name/code/desc/tag', () => {
    expect(filterCatalog(items, { query: 'happy' })).toHaveLength(1)
    expect(filterCatalog(items, { query: 'cst002' })).toHaveLength(1)
    expect(filterCatalog(items, { query: 'BLUE' })).toHaveLength(1)
    expect(filterCatalog(items, { query: 'dog' })).toHaveLength(1)
  })
  it('allTags', () => expect(allTags(items)).toEqual(['cat', 'dog']))
})

describe('moveItem/toggleId', () => {
  it('moves', () => {
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3])
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3])
    expect(moveItem([1, 2, 3], 2, -1)).toEqual([1, 3, 2])
  })
  it('toggles', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b'])
  })
})

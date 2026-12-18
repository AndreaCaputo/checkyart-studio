import { describe, expect, it } from 'vitest'
import type { CatalogItem, Service } from '@/db/types'
import {
  computeTotal,
  moveItem,
  normalizeHex,
  resizeCustomItems,
  toggleCatalogItem,
  validateOrder,
} from './logic'

const cat = (id: string, price?: number): CatalogItem => ({
  id,
  code: `YSU00${id}`,
  category: 'ych',
  name: `Design ${id}`,
  description: '',
  tags: [],
  status: 'active',
  price,
  schemaVersion: 1,
  createdAt: '',
  updatedAt: '',
})

describe('commission logic', () => {
  it('prevents selecting the same design twice unless allowed', () => {
    const a = cat('1')
    let items = toggleCatalogItem([], a, { category: 'ych' })
    expect(items).toHaveLength(1)
    items = toggleCatalogItem(items, a, { category: 'ych' })
    expect(items).toHaveLength(0)
    items = toggleCatalogItem(toggleCatalogItem([], a, { category: 'ych' }), a, { category: 'ych', allowDuplicates: true })
    expect(items).toHaveLength(2)
  })

  it('assigns default tiers to badges', () => {
    const items = toggleCatalogItem(toggleCatalogItem([], cat('1'), { category: 'badge' }), cat('2'), { category: 'badge' })
    expect(items.map((i) => i.tier)).toEqual(['Level1', 'Level2'])
  })

  it('resizes custom expressions keeping existing names and renumbering codes', () => {
    let items = resizeCustomItems([], 3)
    expect(items.map((i) => i.code)).toEqual(['E01', 'E02', 'E03'])
    items = [{ ...items[0], name: 'Eating' }, ...items.slice(1)]
    items = resizeCustomItems(items, 5)
    expect(items[0].name).toBe('Eating')
    expect(items).toHaveLength(5)
    expect(resizeCustomItems(items, 2).map((i) => i.code)).toEqual(['E01', 'E02'])
  })

  it('computes an indicative total', () => {
    const items = [cat('1', 10), cat('2', 15)].map((c) => toggleCatalogItem([], c, { category: 'ych' })[0])
    const byId = new Map([cat('1', 10), cat('2', 15)].map((c) => [c.id, c]))
    expect(computeTotal(items, undefined, byId)).toBe(25)
    expect(computeTotal(items, { price: 12 } as Service, byId)).toBe(24)
    expect(computeTotal([], undefined, byId)).toBeUndefined()
  })

  it('validates required data', () => {
    expect(validateOrder({ clientId: '', items: [], platforms: [] }).map((i) => i.step)).toEqual([1, 3, 4])
  })

  it('normalizes hex and moves items', () => {
    expect(normalizeHex('b9a8ea')).toBe('#B9A8EA')
    expect(normalizeHex('#abc')).toBe('#AABBCC')
    expect(normalizeHex('zzz')).toBeNull()
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1])
  })
})

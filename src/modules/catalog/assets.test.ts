import { describe, expect, it } from 'vitest'
import type { CatalogItem, Service, ServiceCategory } from '@/db/types'
import { batchDuplicates, filterAssets, groupByService, membership, nameClashes, relinkSameAs, resolveCategoryParam, servicesOfCategory } from './assets'

const base = { schemaVersion: 3, createdAt: '2026-01-01', updatedAt: '2026-01-01' }
const asset = (p: Partial<CatalogItem> & { id: string }): CatalogItem => ({
  ...base, code: 'YSU001', assetType: 'emote', name: 'Name', description: '', notes: '', tags: [], status: 'active', ...p,
})
const svc = (p: Partial<Service> & { id: string }): Service => ({
  ...base, code: 'SRV-001', categoryId: 'cat-ych', name: 'S', description: '', assetType: 'emote', prefix: 'YSU',
  catalogItemIds: [], status: 'open', sortOrder: 0, ...p,
})
const cat = (id: string, sortOrder: number, name = id): ServiceCategory => ({ ...base, id, name, kind: 'ych', sortOrder, archived: false })

const cats = [cat('cat-custom', 1, 'CUSTOM'), cat('cat-ych', 0, 'YCH'), cat('cat-badges', 2, 'BADGES')]
const items = [
  asset({ id: 'a', code: 'YSU001', name: 'Eating' }),
  asset({ id: 'b', code: 'YSU002', name: 'Sleeping', notes: 'pillow' }),
  asset({ id: 'c', code: 'BDG001', name: 'Sub badge', assetType: 'badge' }),
  asset({ id: 'd', code: 'CST010', name: 'Old', status: 'archived' }),
  asset({ id: 'e', code: 'CST002', name: 'Loose' }),
]
const services = [
  svc({ id: 's2', name: 'Winter', sortOrder: 1, catalogItemIds: ['b', 'a'] }),
  svc({ id: 's1', name: 'Summer', sortOrder: 0, catalogItemIds: ['a'] }),
  svc({ id: 's3', name: 'Badges', categoryId: 'cat-badges', catalogItemIds: ['c', 'd'] }),
]
const member = membership(services, cats)

describe('membership / servicesOfCategory', () => {
  it('maps assets to services in display order', () => {
    expect(member.get('a')!.map((s) => s.id)).toEqual(['s1', 's2'])
    expect(member.get('e')).toBeUndefined()
  })
  it('sorts services in a category', () => expect(servicesOfCategory(services, 'cat-ych').map((s) => s.id)).toEqual(['s1', 's2']))
})

describe('filterAssets', () => {
  it('defaults to active, sorted by code', () => expect(filterAssets(items, {}, member).map((i) => i.id)).toEqual(['c', 'e', 'a', 'b']))
  it('by type', () => expect(filterAssets(items, { assetType: 'badge' }, member).map((i) => i.id)).toEqual(['c']))
  it('archived', () => expect(filterAssets(items, { status: 'archived' }, member).map((i) => i.id)).toEqual(['d']))
  it('no service', () => expect(filterAssets(items, { service: 'none', status: 'all' }, member).map((i) => i.id)).toEqual(['e']))
  it('by service', () => expect(filterAssets(items, { service: 's2' }, member).map((i) => i.id)).toEqual(['a', 'b']))
  it('search name/code/notes/service', () => {
    expect(filterAssets(items, { query: 'ysu002' }, member)).toHaveLength(1)
    expect(filterAssets(items, { query: 'PILLOW' }, member)).toHaveLength(1)
    expect(filterAssets(items, { query: 'winter' }, member).map((i) => i.id)).toEqual(['a', 'b'])
  })
})

describe('groupByService', () => {
  it('groups category → service → assets in service order', () => {
    const { groups, unassigned } = groupByService(cats, services, items)
    expect(groups.map((g) => g.category?.id)).toEqual(['cat-ych', 'cat-badges'])
    expect(groups[0].services.map((s) => [s.service.id, s.items.map((i) => i.id)])).toEqual([
      ['s1', ['a']],
      ['s2', ['b', 'a']],
    ])
    expect(unassigned.map((i) => i.id)).toEqual(['e'])
  })
  it('respects visible filter and drops empty services', () => {
    const { groups } = groupByService(cats, services, items, { visible: new Set(['b']) })
    expect(groups).toHaveLength(1)
    expect(groups[0].services.map((s) => s.service.id)).toEqual(['s2'])
  })
  it('keepEmpty keeps services', () => {
    const { groups } = groupByService(cats, services, items, { visible: new Set(), keepEmpty: true })
    expect(groups.flatMap((g) => g.services)).toHaveLength(3)
  })
})

describe('nameClashes / batchDuplicates', () => {
  it('matches trimmed, case-insensitive names', () => {
    expect(nameClashes('  eating ', items).map((i) => i.id)).toEqual(['a'])
    expect(nameClashes('Eating', items, 'a')).toEqual([])
    expect(nameClashes('', items)).toEqual([])
  })
  it('finds duplicates within a batch', () => expect(batchDuplicates(['h1', 'h2', 'h1', undefined, 'h2'])).toEqual([-1, -1, 0, -1, 1]))
})

describe('resolveCategoryParam', () => {
  it('maps legacy keys, ids and names', () => {
    expect(resolveCategoryParam('ych', cats)).toBe('cat-ych')
    expect(resolveCategoryParam('badge', cats)).toBe('cat-badges')
    expect(resolveCategoryParam('cat-custom', cats)).toBe('cat-custom')
    expect(resolveCategoryParam('Custom', cats)).toBe('cat-custom')
    expect(resolveCategoryParam(null, cats)).toBeUndefined()
  })
})

describe('relinkSameAs', () => {
  it('clears or re-points duplicates after a removal', () => {
    const list = [
      { key: 'a', hash: 'h' },
      { key: 'b', hash: 'h', sameAs: 'a' },
      { key: 'c', hash: 'h', sameAs: 'a' },
    ]
    expect(relinkSameAs(list.slice(1)).map((p) => p.sameAs)).toEqual([undefined, 'b'])
    expect(relinkSameAs([list[0], list[1]])[1]).toBe(list[1])
  })
})

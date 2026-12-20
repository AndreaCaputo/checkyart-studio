import { describe, expect, it } from 'vitest'
import type { CatalogItem, Service } from '@/db/types'
import { DEFAULT_EXPORT_SPECS } from '@/modules/export/platformSpecs'
import {
  addLine,
  countOf,
  effectivePlatforms,
  freeLine,
  groupCart,
  lineFromAsset,
  moveItem,
  normalizeHex,
  platformOptions,
  removeOne,
  removeService,
  rgbToHex,
  stepIndex,
  validateOrder,
} from './logic'

const asset = (id: string, code: string, price?: number): CatalogItem => ({
  id, code, assetType: 'emote', name: `Design ${id}`, description: '', notes: '', tags: [], status: 'active', price,
  schemaVersion: 3, createdAt: '', updatedAt: '',
})
const service = (id: string, name: string, price?: number, assetType: 'emote' | 'badge' = 'emote'): Service => ({
  id, code: 'SRV', categoryId: 'cat-ych', name, description: '', price, assetType, prefix: 'YSU', catalogItemIds: [],
  status: 'open', sortOrder: 0, schemaVersion: 3, createdAt: '', updatedAt: '',
})

const summer = service('s1', 'Summer YCH', 25)
const stat = service('s2', 'Static YCH', 15)

describe('multi-service cart (TEST C)', () => {
  it('keeps assets from several services and allows repeats', () => {
    let items = addLine([], lineFromAsset(asset('a', 'YSU001'), summer, 'ych'))
    items = addLine(items, lineFromAsset(asset('b', 'YSU002'), summer, 'ych'))
    items = addLine(items, lineFromAsset(asset('c', 'STA001'), stat, 'ych'))
    items = addLine(items, lineFromAsset(asset('d', 'STA002'), stat, 'ych'))
    items = addLine(items, lineFromAsset(asset('a', 'YSU001'), summer, 'ych')) // Eating × 2
    expect(items).toHaveLength(5)
    expect(countOf(items, 'a', 's1')).toBe(2)
    const groups = groupCart(items)
    expect(groups.map((g) => [g.serviceName, g.count, g.subtotal])).toEqual([
      ['Summer YCH', 3, 75],
      ['Static YCH', 2, 30],
    ])
    expect(groups[0].rows.map((r) => [r.code, r.qty])).toEqual([
      ['YSU001', 2],
      ['YSU002', 1],
    ])
    // Removing one unit or a whole service never touches the others.
    items = removeOne(items, 'a', 's1')
    expect(countOf(items, 'a', 's1')).toBe(1)
    expect(removeService(items, 's1').map((i) => i.code)).toEqual(['STA001', 'STA002'])
  })

  it('asset price override wins over the service price', () => {
    expect(lineFromAsset(asset('x', 'YSU009', 40), summer, 'ych').unitPrice).toBe(40)
    expect(lineFromAsset(asset('y', 'YSU010'), undefined, 'custom').unitPrice).toBe(0)
  })

  it('numbers free-form lines per type and gives badges a tier', () => {
    const badges = service('b', 'Sub badges', 10, 'badge')
    let items = addLine([], freeLine(undefined, 'custom', 'emote', 'Eating'))
    items = addLine(items, freeLine(badges, 'custom', 'badge', 'Heart'))
    items = addLine(items, freeLine(undefined, 'custom', 'emote', 'Hype'))
    expect(items.map((i) => i.code)).toEqual(['E01', 'B01', 'E02'])
    expect(items[1].tier).toBe('Level1')
    expect(items[1].unitPrice).toBe(10)
  })
})

describe('platforms depend on the cart', () => {
  it('lists only formats for asset types in the cart', () => {
    const emotes = platformOptions([{ assetType: 'emote' }], DEFAULT_EXPORT_SPECS)
    expect(emotes.find((o) => o.platform === 'twitch')!.formats).toEqual([{ assetType: 'emote', sizes: '112 / 56 / 28 px', maxFileKB: undefined }])
    const mixed = platformOptions([{ assetType: 'emote' }, { assetType: 'badge' }], DEFAULT_EXPORT_SPECS)
    expect(mixed.find((o) => o.platform === 'twitch')!.formats.map((f) => f.assetType)).toEqual(['badge', 'emote'])
    expect(platformOptions([], DEFAULT_EXPORT_SPECS)).toEqual([])
    const onlyTwitchBadges = platformOptions([{ assetType: 'badge' }], DEFAULT_EXPORT_SPECS.filter((s) => s.platform === 'twitch'))
    expect(effectivePlatforms(['twitch', 'discord'], onlyTwitchBadges)).toEqual(['twitch'])
  })
})

describe('validation and helpers', () => {
  it('points each issue to its step', () => {
    const issues = validateOrder({ clientId: '', items: [], platforms: [], privacy: { option: 'other', notes: '' } })
    expect(issues.map((i) => i.step)).toEqual(['client', 'assets', 'terms'])
  })
  it('steps, hex and moves', () => {
    expect(stepIndex('platforms')).toBe(2)
    expect(stepIndex(null)).toBe(0)
    expect(normalizeHex('abc')).toBe('#AABBCC')
    expect(normalizeHex('zz')).toBeNull()
    expect(rgbToHex(185, 168, 234)).toBe('#B9A8EA')
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1])
  })
})

describe('wizard steps', () => {
  it('old ?step=review links land on Terms & Pricing', async () => {
    const { STEPS, stepIndex } = await import('./logic')
    expect(STEPS[stepIndex('review')].key).toBe('terms')
    expect(STEPS.map((s) => s.key)).toEqual(['client', 'assets', 'platforms', 'details', 'terms'])
  })
})

import { describe, expect, it } from 'vitest'
import type { Order, Template } from '@/db/types'
import { backgroundColorsFor, cellsFromGrid, cellsFromTemplate, exportableCells, resolveAssetType,
  cellAssetType, sliceItem } from './session'

const template = {
  id: 't1',
  code: 'TPL-0001',
  name: 'Board',
  clientName: 'Mochi',
  platforms: ['twitch'],
  schemaVersion: 1,
  createdAt: '',
  updatedAt: '',
  settings: {
    canvasWidth: 2000,
    canvasHeight: 1000,
    columns: 2,
    rows: 1,
    cellSize: 800,
    margin: 100,
    gap: 100,
    labelHeight: 60,
    headerHeight: 0,
    footerHeight: 0,
    background: '#D8D4FA',
    cellColor: '#FFFFFF',
    basePoseOpacity: 0.3,
    assetType: 'Custom Emotes',
  },
  cells: [
    { index: 1, code: 'E02', name: 'Love', itemId: 'i2', rect: { x: 1100, y: 100, w: 800, h: 800 }, labelRect: { x: 1100, y: 40, w: 800, h: 60 } },
    { index: 0, code: 'E01', name: 'Hype', itemId: 'i1', rect: { x: 100, y: 100, w: 800, h: 800 }, labelRect: { x: 100, y: 40, w: 800, h: 60 } },
  ],
} as unknown as Template

const order = {
  id: 'o1',
  category: 'badge',
  items: [
    { id: 'i1', code: 'E01', name: 'Hype', notes: '', tier: '1 month', assetType: 'badge' },
    { id: 'i2', code: 'E02', name: 'Love', notes: '', assetType: 'badge' },
  ],
} as unknown as Order

describe('session', () => {
  it('scales template cells to the uploaded size and keeps order item data', () => {
    const cells = cellsFromTemplate(template, 1000, 500, order)
    expect(cells.map((c) => c.index)).toEqual([0, 1])
    expect(cells[0].rect).toEqual({ x: 50, y: 50, w: 400, h: 400 })
    expect(cells[0].tier).toBe('1 month')
    expect(cells[1].itemId).toBe('i2')
  })
  it('asset type: badge from order category or template asset type', () => {
    expect(resolveAssetType(template, order)).toBe('badge')
    expect(resolveAssetType(template)).toBe('emote')
    expect(resolveAssetType({ ...template, settings: { ...template.settings, assetType: 'Badges' } })).toBe('badge')
  })
  it('asset type per cell in a mixed cart', () => {
    const mixed = { ...order, items: [{ ...order.items[0], assetType: 'emote' }, order.items[1]] } as Order
    expect(cellAssetType('i1', template, mixed)).toBe('emote')
    expect(cellAssetType('i2', template, mixed)).toBe('badge')
  })
  it('background colours from template', () => {
    expect(backgroundColorsFor(template)).toEqual([
      [255, 255, 255],
      [216, 212, 250],
    ])
    expect(backgroundColorsFor()).toEqual([[255, 255, 255]])
  })
  it('grid cells keep typed names; only processed, included, non-empty cells export', () => {
    const a = cellsFromGrid([{ x: 0, y: 0, w: 10, h: 10 }])
    a[0].name = 'wave'
    const b = cellsFromGrid([{ x: 0, y: 0, w: 12, h: 12 }, { x: 20, y: 0, w: 12, h: 12 }], a)
    expect(b[0].name).toBe('wave')
    expect(b[1].code).toBe('C02')
    const blob = new Blob(['x'])
    b[0].result = { index: 0, empty: false, mode: 'alpha', bbox: { x: 0, y: 0, w: 1, h: 1 }, blob, removedComponents: 0 }
    b[1].result = { index: 1, empty: true, mode: 'alpha', bbox: null, removedComponents: 0 }
    expect(exportableCells(b).map((c) => c.index)).toEqual([0])
    b[0].include = false
    expect(exportableCells(b)).toHaveLength(0)
    const cells = cellsFromTemplate(template, 2000, 1000, order)
    expect(sliceItem(cells[0], 'f1', 'badge')).toEqual({ cellIndex: 0, code: 'E01', name: 'Hype', itemId: 'i1', assetType: 'badge', fileId: 'f1', tier: '1 month' })
  })
})

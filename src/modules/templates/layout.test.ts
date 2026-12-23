import { describe, expect, it } from 'vitest'
import type { Rect } from '@/db/types'
import {
  DEFAULT_SETTINGS,
  balancedRows,
  chromeRects,
  effectiveSettings,
  layoutTemplate,
  maxCellSizeForCap,
  validateGrid,
  type CellInput,
  type GeneratorSettings,
} from './layout'
import { assetCountLabel, assetKind, assetTypeForItems, defaultCell, fileSafe, resizeCells } from './labels'

const items = (n: number): CellInput[] => Array.from({ length: n }, (_, i) => defaultCell(i))
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const inside = (r: Rect, W: number, H: number) => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H
const ints = (r: Rect) => [r.x, r.y, r.w, r.h].every(Number.isInteger)

// Small cells so all n up to 30 also fit the iPad cap in content mode.
const small: GeneratorSettings = { ...DEFAULT_SETTINGS, cellSize: 300, margin: 60, gap: 40, labelHeight: 50, headerHeight: 120, footerHeight: 50 }

function checkInvariants(s: GeneratorSettings, n: number) {
  const l = layoutTemplate(s, items(n))
  expect(l.cells).toHaveLength(n)
  // codes preserved, indices sequential, no duplicates
  l.cells.forEach((c, i) => {
    expect(c.index).toBe(i)
    expect(c.code).toBe(defaultCell(i).code)
  })
  // row balance
  expect(l.rowLengths.reduce((a, b) => a + b, 0)).toBe(n)
  expect(Math.max(...l.rowLengths) - Math.min(...l.rowLengths)).toBeLessThanOrEqual(1)
  expect(Math.max(...l.rowLengths)).toBe(l.columns)
  expect(l.rowLengths.every((x) => x > 0)).toBe(true)
  for (const c of l.cells) {
    expect(ints(c.rect) && ints(c.labelRect)).toBe(true)
    expect(inside(c.rect, l.canvasWidth, l.canvasHeight)).toBe(true)
    expect(inside(c.labelRect, l.canvasWidth, l.canvasHeight)).toBe(true)
    expect(c.rect.w).toBe(l.cellSize)
    expect(c.rect.h).toBe(l.cellSize)
    // label directly above, same x/width, never inside any cell
    expect(c.labelRect.x).toBe(c.rect.x)
    expect(c.labelRect.w).toBe(c.rect.w)
    expect(c.labelRect.y + c.labelRect.h).toBe(c.rect.y)
    for (const d of l.cells) expect(overlap(c.labelRect, d.rect)).toBe(false)
    expect(overlap(c.labelRect, l.header) || overlap(c.labelRect, l.footer)).toBe(false)
    expect(overlap(c.rect, l.header) || overlap(c.rect, l.footer)).toBe(false)
  }
  for (let i = 0; i < l.cells.length; i++)
    for (let j = i + 1; j < l.cells.length; j++) expect(overlap(l.cells[i].rect, l.cells[j].rect)).toBe(false)
  // symmetric margins: grid bounding box centered horizontally (±1px)
  const minX = Math.min(...l.cells.map((c) => c.rect.x))
  const maxX = Math.max(...l.cells.map((c) => c.rect.x + c.rect.w))
  expect(Math.abs(minX - (l.canvasWidth - maxX))).toBeLessThanOrEqual(1)
  expect(minX).toBeGreaterThanOrEqual(s.margin)
  // shorter rows centered within 1px
  let k = 0
  for (const len of l.rowLengths) {
    const row = l.cells.slice(k, k + len)
    k += len
    const left = row[0].rect.x
    const right = row[len - 1].rect.x + row[len - 1].rect.w
    expect(Math.abs(left - minX - (maxX - right))).toBeLessThanOrEqual(1)
  }
  // header/footer pinned to margins
  expect(l.header).toEqual(chromeRects({ ...s, canvasWidth: l.canvasWidth, canvasHeight: l.canvasHeight }).header)
  expect(l.footer).toEqual(chromeRects({ ...s, canvasWidth: l.canvasWidth, canvasHeight: l.canvasHeight }).footer)
  return l
}

describe('layoutTemplate — fit to content', () => {
  it.each(Array.from({ length: 30 }, (_, i) => i + 1))('n=%i: exactly n cells, valid geometry', (n) => {
    const l = checkInvariants(small, n)
    expect(l.cellSize).toBe(300)
    expect(l.errors).toEqual([])
    // derived canvas formula
    const s = small
    expect(l.canvasWidth).toBe(2 * s.margin + l.columns * 300 + (l.columns - 1) * s.gap)
    expect(l.canvasHeight).toBe(
      2 * s.margin + s.headerHeight + s.gap + l.rows * (s.labelHeight + 300) + (l.rows - 1) * s.gap + s.gap + s.footerHeight,
    )
  })

  it('picks balanced landscape grids for common counts', () => {
    const g = (n: number) => {
      const l = layoutTemplate(DEFAULT_SETTINGS, items(n))
      return `${l.columns}x${l.rows}:${l.rowLengths.join('-')}`
    }
    expect(g(1)).toBe('1x1:1')
    expect(g(2)).toBe('2x1:2')
    expect(g(4)).toBe('2x2:2-2')
    expect(g(7)).toBe('4x2:4-3')
    expect(g(5)).toBe('3x2:3-2')
  })

  it('portrait canvas hint prefers taller grids', () => {
    const land = layoutTemplate(DEFAULT_SETTINGS, items(12))
    const port = layoutTemplate({ ...DEFAULT_SETTINGS, canvasWidth: 3072, canvasHeight: 4096 }, items(12))
    expect(port.rows).toBeGreaterThan(land.rows)
  })

  it('no header/footer → no separator gaps', () => {
    const s = { ...small, headerHeight: 0, footerHeight: 0 }
    const l = layoutTemplate(s, items(3))
    expect(l.canvasHeight).toBe(2 * s.margin + l.rows * (s.labelHeight + 300) + (l.rows - 1) * s.gap)
  })

  it('flags canvases over the iPad cap', () => {
    const l = layoutTemplate({ ...DEFAULT_SETTINGS, cellSize: 1000 }, items(20))
    expect(l.fits).toBe(false)
    expect(l.errors.length).toBeGreaterThan(0)
    expect(l.cells).toHaveLength(20) // still previewable
  })
})

describe('layoutTemplate — fit to canvas', () => {
  const fc: GeneratorSettings = { ...small, fitMode: 'canvas', canvasWidth: 3000, canvasHeight: 2200 }
  it.each(Array.from({ length: 30 }, (_, i) => i + 1))('n=%i fits the given canvas', (n) => {
    const l = checkInvariants(fc, n)
    expect(l.canvasWidth).toBe(3000)
    expect(l.canvasHeight).toBe(2200)
    expect(l.cellSize).toBeGreaterThan(0)
    // largest: one more px would not fit
    const more = l.columns * (l.cellSize + 1) + (l.columns - 1) * fc.gap
    const moreH = l.rows * (fc.labelHeight + l.cellSize + 1) + (l.rows - 1) * fc.gap
    const availW = 3000 - 2 * fc.margin
    const availH = 2200 - 2 * fc.margin - fc.headerHeight - fc.footerHeight - 2 * fc.gap
    expect(more > availW || moreH > availH).toBe(true)
  })

  it('errors when the canvas is too small', () => {
    const l = layoutTemplate({ ...fc, canvasWidth: 200, canvasHeight: 200 }, items(4))
    expect(l.cells).toHaveLength(0)
    expect(l.errors.length).toBe(1)
  })
})

describe('manual grid', () => {
  it('accepts grids that fit n exactly', () => {
    const l = layoutTemplate({ ...small, gridMode: 'manual', columns: 3, rows: 3 }, items(7))
    expect(l.rowLengths).toEqual([3, 2, 2])
    expect(l.cells).toHaveLength(7)
    const l2 = layoutTemplate({ ...small, gridMode: 'manual', columns: 7, rows: 1 }, items(7))
    expect(l2.rowLengths).toEqual([7])
  })
  it.each([
    [7, 2, 3], // too few cells
    [7, 8, 1], // empty rows
    [7, 2, 5], // empty column
    [4, 0, 4],
  ])('rejects n=%i rows=%i cols=%i', (n, rows, cols) => {
    expect(validateGrid(n, rows, cols)).not.toBeNull()
    const l = layoutTemplate({ ...small, gridMode: 'manual', rows, columns: cols }, items(n))
    expect(l.cells).toHaveLength(0)
    expect(l.errors.length).toBeGreaterThan(0)
  })
  it('validateGrid ok', () => {
    expect(validateGrid(7, 2, 4)).toBeNull()
    expect(validateGrid(30, 5, 6)).toBeNull()
  })
})

describe('helpers', () => {
  it('balancedRows', () => {
    expect(balancedRows(7, 2)).toEqual([4, 3])
    expect(balancedRows(10, 3)).toEqual([4, 3, 3])
    expect(balancedRows(0, 2)).toEqual([])
  })
  it('empty input is an error', () => {
    expect(layoutTemplate(small, []).errors.length).toBe(1)
  })
  it('keeps itemId and base pose on cells', () => {
    const l = layoutTemplate(small, [{ code: 'YSU001', name: 'Eating', itemId: 'it1', baseImageFileId: 'f1' }])
    expect(l.cells[0]).toMatchObject({ code: 'YSU001', name: 'Eating', itemId: 'it1', baseImageFileId: 'f1' })
  })
  it('keeps the note on cells without moving anything', () => {
    const plain = items(3)
    const noted = plain.map((c, i) => ({ ...c, note: i === 0 ? 'Hat: cap #FFAA00' : '' }))
    const a = layoutTemplate(small, plain)
    const b = layoutTemplate(small, noted)
    expect(b.cells[0].note).toBe('Hat: cap #FFAA00')
    expect('note' in b.cells[1]).toBe(false)
    expect(b.cells.map((c) => [c.rect, c.labelRect])).toEqual(a.cells.map((c) => [c.rect, c.labelRect]))
    expect([b.canvasWidth, b.canvasHeight]).toEqual([a.canvasWidth, a.canvasHeight])
  })
  it('maxCellSizeForCap finds the largest fitting size', () => {
    const s = { ...DEFAULT_SETTINGS, cellSize: 1000 }
    const size = maxCellSizeForCap(s, items(20))!
    expect(size).toBeGreaterThan(100)
    expect(size).toBeLessThan(1000)
    expect(layoutTemplate({ ...s, cellSize: size }, items(20)).fits).toBe(true)
    expect(layoutTemplate({ ...s, cellSize: size + 1 }, items(20)).fits).toBe(false)
    expect(maxCellSizeForCap({ ...s, cellSize: 300 }, items(2))).toBe(300)
  })
  it('effectiveSettings stores the real canvas and grid', () => {
    const l = layoutTemplate(small, items(7))
    const e = effectiveSettings(small, l)
    expect([e.canvasWidth, e.canvasHeight, e.columns, e.rows, e.cellSize]).toEqual([
      l.canvasWidth,
      l.canvasHeight,
      l.columns,
      l.rows,
      l.cellSize,
    ])
  })
  it('labels', () => {
    expect(assetCountLabel(7, 'Custom Emotes')).toBe('7 Custom Emotes')
    expect(assetCountLabel(1, 'Custom Emotes')).toBe('1 Custom Emote')
    expect(assetTypeForItems([{ assetType: 'badge', kind: 'custom' }])).toBe('Sub Badges')
    expect(assetTypeForItems([{ assetType: 'emote', kind: 'ych' }])).toBe('YCH Emotes')
    expect(assetKind('Sub Badges')).toBe('badge')
    expect(assetKind('YCH Emotes')).toBe('emote')
    expect(fileSafe(' Mia Rossi! ')).toBe('Mia_Rossi')
  })
  it('resizeCells keeps edits', () => {
    const edited = [{ code: 'X1', name: 'Hype' }]
    const r = resizeCells(edited, 3)
    expect(r).toEqual([{ code: 'X1', name: 'Hype' }, defaultCell(1), defaultCell(2)])
    expect(resizeCells(r, 1)).toEqual(edited)
  })
})

import { assetKinds as kindsOf } from './labels'
describe('mixed carts', () => {
  it('names both kinds so the header lists emote and badge formats', () => {
    expect(kindsOf('Emotes & Badges')).toEqual(['emote', 'badge'])
    expect(kindsOf('Sub Badges')).toEqual(['badge'])
    expect(kindsOf('YCH Emotes')).toEqual(['emote'])
  })
  it('prints no platform sizes for native types', () => {
    for (const x of ['Illustrations', 'Twitch Assets', 'Assets']) expect(kindsOf(x)).toEqual([])
    expect(kindsOf('Twitch Emotes')).toEqual(['emote'])
    expect(defaultCell(0, assetKind('Illustrations'))).toEqual({ code: 'A01', name: 'Asset 1' })
  })
  it('mixed carts keep only the sizes of the emotes and badges present', () => {
    const label = (...types: ('emote' | 'badge' | 'illustration' | 'twitch')[]) =>
      assetTypeForItems(types.map((assetType) => ({ assetType, kind: 'custom' as const })))
    expect(label('illustration', 'twitch')).toBe('Assets')
    expect(kindsOf(label('emote', 'illustration'))).toEqual(['emote'])
    expect(kindsOf(label('badge', 'illustration'))).toEqual(['badge'])
    expect(kindsOf(label('emote', 'badge', 'twitch'))).toEqual(['emote', 'badge'])
    expect(label('emote', 'badge')).toBe('Emotes & Badges')
  })
})

import { describe, expect, it } from 'vitest'
import {
  chatStripLayout,
  clampOutputSize,
  fitInto,
  gridPlan,
  isDarkColor,
  layoutAssets,
  layoutGrid,
  layoutRow,
  layoutShowcase,
  moveItem,
  safeFileName,
  seededRandom,
  type Box,
} from './layout'

const box: Box = { x: 100, y: 50, w: 1600, h: 700 }
const inside = (r: Box, b: Box, labelH = 0) =>
  r.x >= b.x - 1e-6 && r.y >= b.y - 1e-6 && r.x + r.w <= b.x + b.w + 1e-6 && r.y + r.h + labelH <= b.y + b.h + 1e-6
const overlap = (a: Box, b: Box, labelH: number) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h + labelH && b.y < a.y + a.h + labelH

describe('fitInto', () => {
  it('contains and centers', () => {
    const r = fitInto(200, 100, { x: 0, y: 0, w: 100, h: 100 })
    expect(r).toEqual({ x: 0, y: 25, w: 100, h: 50 })
  })
  it('handles zero sizes', () => {
    expect(fitInto(0, 10, box).w).toBe(0)
  })
})

describe('gridPlan', () => {
  it('uses one row for a wide box with few items', () => {
    const p = gridPlan(3, 1600, 400, 20, 0)
    expect(p.rows).toBe(1)
    expect(p.cols).toBe(3)
  })
  it('stacks in a tall box', () => {
    expect(gridPlan(4, 400, 1600, 20, 0).cols).toBe(1)
  })
  it('respects forced columns', () => {
    expect(gridPlan(6, 1000, 1000, 10, 0, 6).rows).toBe(1)
  })
})

describe('layouts', () => {
  for (const n of [1, 2, 3, 5, 7, 12]) {
    for (const mode of ['grid', 'row', 'showcase'] as const) {
      it(`${mode} n=${n}: inside box, no overlap`, () => {
        const labelH = 30
        const rects = layoutAssets(mode, n, box, 16, labelH)
        expect(rects).toHaveLength(n)
        rects.forEach((r) => {
          expect(r.w).toBeGreaterThan(0)
          expect(inside(r, box, labelH)).toBe(true)
        })
        for (let i = 0; i < n; i++)
          for (let j = i + 1; j < n; j++) expect(overlap(rects[i] as Box, rects[j] as Box, labelH)).toBe(false)
      })
    }
  }
  it('grid centers a partial last row', () => {
    const r = layoutGrid(5, { x: 0, y: 0, w: 900, h: 600 }, 0, 0, { cols: 3 })
    const first = r[3] as Box
    const second = r[4] as Box
    expect((first.x + second.x + second.w) / 2).toBeCloseTo(450, 5)
  })
  it('row keeps a single y', () => {
    const ys = new Set(layoutRow(4, box, 10, 0).map((r) => r.y))
    expect(ys.size).toBe(1)
  })
  it('showcase hero is the biggest', () => {
    const r = layoutShowcase(5, box, 16, 20)
    const hero = r[0] as Box
    r.slice(1).forEach((s) => expect(s.w).toBeLessThan(hero.w))
  })
  it('empty', () => {
    expect(layoutAssets('grid', 0, box, 10, 0)).toEqual([])
  })
})

describe('chatStripLayout', () => {
  it('lays 112/56/28 side by side, vertically centered', () => {
    const s = chatStripLayout(1)
    expect(s.items.map((i) => i.w)).toEqual([112, 56, 28])
    expect(s.items[1]!.x).toBeGreaterThan(s.items[0]!.x + 112)
    const c0 = s.items[0]!.y + s.items[0]!.h / 2
    const c2 = s.items[2]!.y + s.items[2]!.h / 2
    expect(c0).toBeCloseTo(c2)
    expect(s.width).toBeGreaterThan(112 + 56 + 28)
  })
  it('scales', () => {
    expect(chatStripLayout(2).items[0]!.w).toBe(224)
  })
})

describe('helpers', () => {
  it('moveItem', () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1])
    expect(moveItem([1, 2, 3], 2, 3)).toEqual([1, 2, 3])
  })
  it('isDarkColor', () => {
    expect(isDarkColor('#2B2050')).toBe(true)
    expect(isDarkColor('#FFFFFF')).toBe(false)
  })
  it('clampOutputSize', () => {
    expect(clampOutputSize(10)).toBe(256)
    expect(clampOutputSize(99999)).toBe(4096)
    expect(clampOutputSize(NaN)).toBe(1080)
  })
  it('seededRandom is deterministic', () => {
    expect(seededRandom(5)()).toBe(seededRandom(5)())
  })
  it('safeFileName', () => {
    expect(safeFileName(' Luna Vtuber! ')).toBe('Luna_Vtuber')
    expect(safeFileName('///')).toBe('Checkyart')
  })
})

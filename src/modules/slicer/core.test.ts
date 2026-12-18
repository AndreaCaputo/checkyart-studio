import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DETECT,
  applyMask,
  borderMedianColor,
  cleanMask,
  computePlacement,
  connectedComponents,
  detectCell,
  dragRect,
  expandRect,
  floodMask,
  gridRects,
  marginSampleRects,
  maskBBox,
  matchByAspect,
  parseHex,
  scaleRect,
  sliceFileName,
  verifyBackground,
  type DetectOptions,
  type Rect,
} from './core'
import { BOARD, CELLS, EXPECTED, INK, LAVENDER, WHITE, alphaBoard, crop, fillRect, flattenedBoard, type Buffer } from './testFixtures'

const PAD = 8
const opts = (o: Partial<DetectOptions> = {}): DetectOptions => ({
  ...DEFAULT_DETECT,
  backgroundColors: [WHITE, LAVENDER],
  ...o,
})

/** Mirror of the pipeline: read cell + padding, detect, return bbox in image coords. */
function detect(board: Buffer, cell: Rect, o: DetectOptions) {
  const reg = expandRect(cell, PAD)
  const buf = crop(board, reg)
  const local = { x: cell.x - reg.x, y: cell.y - reg.y, w: cell.w, h: cell.h }
  const d = detectCell(buf.data, buf.width, buf.height, local, o)
  const bbox = d.bbox && { x: d.bbox.x + reg.x, y: d.bbox.y + reg.y, w: d.bbox.w, h: d.bbox.h }
  return { ...d, bbox, buf, reg }
}

describe('detectCell — alpha (template layer hidden)', () => {
  const board = alphaBoard()
  it.each(CELLS.map((c, i) => [i, c] as const))('cell %i bbox', (i, cell) => {
    const d = detect(board, cell, opts())
    expect(d.mode).toBe('alpha')
    expect(d.empty).toBe(EXPECTED[i] === null)
    expect(d.bbox).toEqual(EXPECTED[i])
  })
  it('keeps strokes crossing the cell edge (outward padding)', () => {
    const d = detect(board, CELLS[0], opts())
    expect(d.bbox!.x + d.bbox!.w).toBe(123) // stroke ends 3px past the cell edge (120)
  })
  it('drops noise specks below minComponentSize', () => {
    const d = detect(board, CELLS[3], opts())
    expect(d.removedComponents).toBeGreaterThanOrEqual(1)
    const withNoise = detect(board, CELLS[3], opts({ minComponentSize: 1 }))
    expect(withNoise.bbox).toEqual({ x: 150, y: 150, w: 72, h: 72 })
  })
})

describe('detectCell — flattened (opaque export)', () => {
  const board = flattenedBoard()
  it.each(CELLS.map((c, i) => [i, c] as const))('cell %i bbox', (i, cell) => {
    const d = detect(board, cell, opts())
    expect(d.mode).toBe('flattened')
    expect(d.empty).toBe(EXPECTED[i] === null)
    expect(d.bbox).toEqual(EXPECTED[i])
  })

  it('keeps near-white fill enclosed by an outline, removes white/lavender background', () => {
    const d = detect(board, CELLS[0], opts())
    const at = (x: number, y: number) => d.mask[(y - d.reg.y) * d.buf.width + (x - d.reg.x)]
    expect(at(55, 55)).toBe(255) // near-white enclosed fill
    expect(at(25, 100)).toBe(0) // white cell background
    expect(at(14, 14)).toBe(0) // lavender margin
    expect(at(31, 31)).toBe(255) // outline interior pixel
  })

  it('ignores label text that sits outside the cell (caught by padding)', () => {
    const d = detect(board, CELLS[2], opts())
    expect(d.empty).toBe(true)
  })

  it('only the cell colour known (no template): the board colour is estimated from the margin ring', () => {
    const d = detect(board, CELLS[1], opts({ backgroundColors: [WHITE], tolerance: 30, autoBackground: true }))
    expect(d.bbox).toEqual(EXPECTED[1])
  })

  it('keeps a near-white interior of an outline that overflows the cell edge', () => {
    const b = flattenedBoard()
    const c = CELLS[2] // 20,140 100x100
    fillRect(b, { x: 15, y: 160, w: 50, h: 50 }, INK) // crosses the left edge by 5px
    fillRect(b, { x: 18, y: 163, w: 44, h: 44 }, [244, 244, 246])
    const d = detect(b, c, opts())
    const at = (x: number, y: number) => d.mask[(y - d.reg.y) * d.buf.width + (x - d.reg.x)]
    expect(at(21, 180)).toBe(255) // interior right next to the cell edge
    expect(at(40, 180)).toBe(255)
    expect(d.bbox).toEqual({ x: 15, y: 160, w: 50, h: 50 })
  })

  it('manual grid off by a few px, no template colours: board colour is estimated', () => {
    const shifted = CELLS.map((c) => ({ x: c.x - 5, y: c.y - 4, w: c.w + 3, h: c.h + 2 }))
    shifted.forEach((cell, i) => {
      const d = detect(board, cell, opts({ backgroundColors: [WHITE], autoBackground: true }))
      expect(d.bbox).toEqual(EXPECTED[i])
    })
  })
})

describe('floodMask soft edge + applyMask', () => {
  it('gives partial alpha to light antialiased edge pixels and unblends them', () => {
    const b: Buffer = { data: new Uint8ClampedArray(9 * 9 * 4), width: 9, height: 9 }
    fillRect(b, { x: 0, y: 0, w: 9, h: 9 }, WHITE)
    fillRect(b, { x: 2, y: 2, w: 5, h: 5 }, [200, 200, 200]) // antialias ring
    fillRect(b, { x: 3, y: 3, w: 3, h: 3 }, [0, 0, 0])
    const m = floodMask(b.data, 9, 9, [WHITE], 40)
    expect(m[0]).toBe(0)
    expect(m[4 * 9 + 4]).toBe(255)
    const edge = m[2 * 9 + 4]
    expect(edge).toBeGreaterThan(0)
    expect(edge).toBeLessThan(255)
    applyMask(b.data, m, [WHITE])
    const i = (2 * 9 + 4) * 4
    expect(b.data[i + 3]).toBe(edge)
    expect(b.data[i]).toBeLessThan(200) // white contribution removed (darker = less halo)
    expect(b.data[3]).toBe(0)
  })
})

describe('components / bbox', () => {
  it('8-connected labelling and bbox', () => {
    const w = 6
    const m = new Uint8ClampedArray(36)
    m[0] = 255
    m[7] = 255 // diagonal → same component
    m[35] = 255
    const cc = connectedComponents(m, w, 6)
    expect(cc.count).toBe(2)
    expect(cc.sizes.slice(1).sort()).toEqual([1, 2])
    expect(maskBBox(m, w, 6)).toEqual({ x: 0, y: 0, w: 6, h: 6 })
    cleanMask(m, w, 6, 2)
    expect(maskBBox(m, w, 6)).toEqual({ x: 0, y: 0, w: 2, h: 2 })
  })
  it('empty mask → null', () => {
    expect(maskBBox(new Uint8ClampedArray(16), 4, 4)).toBeNull()
  })
  it('border median colour', () => {
    const b = flattenedBoard()
    expect(borderMedianColor(b.data, b.width, CELLS[2])).toEqual(WHITE)
  })
})

describe('centering', () => {
  it('fits a wide bbox centered with safety margin', () => {
    const p = computePlacement(200, 100, { masterSize: 448, marginPct: 5 })
    const safe = 448 - 2 * 22.4
    expect(p.dw).toBeCloseTo(safe)
    expect(p.dh).toBeCloseTo(safe / 2)
    expect(p.dx).toBeCloseTo(22.4)
    expect(p.dy).toBeCloseTo((448 - safe / 2) / 2)
  })
  it('centres by bbox, not by the cell (off-center drawing ends centered)', () => {
    const p = computePlacement(EXPECTED[1]!.w, EXPECTED[1]!.h, { masterSize: 448, marginPct: 0 })
    expect(p.dx + p.dw / 2).toBeCloseTo(224)
    expect(p.dy + p.dh / 2).toBeCloseTo(224)
    expect(p.dw).toBeCloseTo(448)
  })
  it('never crops: zoom and offsets are clamped', () => {
    const p = computePlacement(100, 50, { masterSize: 448, marginPct: 10, zoom: 3, offsetX: 500, offsetY: -500 })
    expect(p.dw).toBeLessThanOrEqual(448 + 1e-9)
    expect(p.dx).toBeGreaterThanOrEqual(0)
    expect(p.dx + p.dw).toBeLessThanOrEqual(448 + 1e-9)
    expect(p.dy).toBe(0)
  })
  it('keeps aspect ratio', () => {
    const p = computePlacement(37, 91, { masterSize: 256, marginPct: 8 })
    expect(p.dw / p.dh).toBeCloseTo(37 / 91)
  })
})

describe('template recognition', () => {
  const tpl = (id: string, w: number, h: number) => ({
    id,
    settings: { canvasWidth: w, canvasHeight: h, background: '#D8D4FA', cellColor: '#FFFFFF' },
  })
  it('matches by aspect ratio with uniform scale, within 0.5%', () => {
    const ms = matchByAspect(1300, 1300, [tpl('a', 2600, 2600), tpl('b', 2600, 2000), tpl('c', 2600, 2610)])
    expect(ms.map((m) => m.template.id)).toEqual(['a', 'c'])
    expect(ms[0].scale).toBeCloseTo(0.5)
    expect(matchByAspect(1300, 1300, [tpl('d', 2600, 2640)])).toHaveLength(0)
  })
  it('verifies the board background in the margins', () => {
    const b = flattenedBoard()
    const rects = marginSampleRects(BOARD.width, BOARD.height, BOARD.margin)
    const samples = rects.map((r) => {
      const c = crop(b, r)
      return { rgb: [c.data[0], c.data[1], c.data[2]] as [number, number, number], alpha: c.data[3] }
    })
    expect(verifyBackground(samples, parseHex('#D8D4FA')!)).toBe('match')
    expect(verifyBackground(samples, parseHex('#203040')!)).toBe('mismatch')
    expect(verifyBackground([{ rgb: [0, 0, 0], alpha: 0 }], LAVENDER)).toBe('transparent')
  })
  it('scales stored cell rects', () => {
    expect(scaleRect({ x: 10, y: 20, w: 30, h: 40 }, 0.5)).toEqual({ x: 5, y: 10, w: 15, h: 20 })
  })
})

describe('manual grid + drag', () => {
  it('grid reproduces the board cells', () => {
    const g = gridRects(260, 260, { rows: 2, cols: 2, marginLeft: 20, marginRight: 20, marginTop: 20, marginBottom: 20, gap: 20 })
    expect(g).toEqual(CELLS)
  })
  it('drag move/resize stays in bounds', () => {
    const b = { x: 0, y: 0, w: 100, h: 100 }
    expect(dragRect({ x: 10, y: 10, w: 20, h: 20 }, 'move', 200, -50, b)).toEqual({ x: 80, y: 0, w: 20, h: 20 })
    expect(dragRect({ x: 10, y: 10, w: 20, h: 20 }, 'se', 5, 7, b)).toEqual({ x: 10, y: 10, w: 25, h: 27 })
    expect(dragRect({ x: 10, y: 10, w: 20, h: 20 }, 'nw', 50, 50, b, 4)).toEqual({ x: 26, y: 26, w: 4, h: 4 })
  })
})

describe('naming', () => {
  it('builds <code>_<name>.png safely', () => {
    expect(sliceFileName('YSU001', 'Ciao Bella!')).toBe('YSU001_Ciao-Bella.png')
    expect(sliceFileName('E01', 'Perché')).toBe('E01_Perche.png')
  })
})

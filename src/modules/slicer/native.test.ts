import { describe, expect, it } from 'vitest'
import type { Order, OrderItem, Template } from '@/db/types'
import { NATIVE_MAX_PIXELS, gridRects, nativeSize, roundNearest, trimTransparent, type Rect } from './core'
import { DEFAULT_SETTINGS, cellAssetType, cellsFromGrid, defaultGrid, detectOptions, linkToLine, linkableLines, resolveAssetType } from './session'
import { processCell, type CanvasFactory, type ImageSource } from './pipeline'

/** RGBA buffer painted by `px(x, y)`. */
function image(w: number, h: number, px: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(px(x, y), (y * w + x) * 4)
  return data
}
const trim = (data: Uint8ClampedArray, w: number, h: number, band: number) =>
  trimTransparent(w, h, (y, bh) => data.subarray(y * w * 4, (y + bh) * w * 4), band)

describe('trimTransparent', () => {
  it('leaves an opaque image whole', () => {
    expect(trim(image(192, 108, () => [20, 30, 40, 255]), 192, 108, 50)).toEqual({ x: 0, y: 0, w: 192, h: 108 })
  })
  it('trims fully transparent borders, across bands, and keeps faint pixels', () => {
    const inside = (x: number, y: number) => x >= 3 && x < 17 && y >= 5 && y < 25
    expect(trim(image(20, 30, (x, y) => [9, 9, 9, inside(x, y) ? 1 : 0]), 20, 30, 7)).toEqual({ x: 3, y: 5, w: 14, h: 20 })
  })
  it('does not trim a white border', () => {
    const data = image(20, 10, (x, y) => (x > 4 && x < 15 && y > 2 && y < 7 ? [200, 0, 0, 255] : [255, 255, 255, 255]))
    expect(trim(data, 20, 10, 512)).toEqual({ x: 0, y: 0, w: 20, h: 10 })
  })
  it('is null when nothing is drawn', () => {
    expect(trim(image(8, 8, () => [255, 255, 255, 0]), 8, 8, 3)).toBeNull()
  })
})

describe('native size', () => {
  it('keeps the size up to 4096×4096 and reduces proportionally past the limit', () => {
    expect(nativeSize(1920, 1080)).toEqual({ w: 1920, h: 1080, reduced: false })
    expect(nativeSize(4096, 4096)).toEqual({ w: 4096, h: 4096, reduced: false })
    const big = nativeSize(8000, 4000)
    expect(big.reduced).toBe(true)
    expect(big.w * big.h).toBeLessThanOrEqual(NATIVE_MAX_PIXELS)
    expect(big.w).toBeGreaterThanOrEqual(4096)
    expect(big.w / big.h).toBeCloseTo(2, 2)
  })
  it('rounds cell edges to the nearest pixel', () => {
    expect(roundNearest({ x: 10.4, y: 9.6, w: 100.2, h: 50 })).toEqual({ x: 10, y: 10, w: 101, h: 50 })
  })
})

describe('processCell native', () => {
  const draws: number[][] = []
  const sizes: number[][] = []
  const factory = (alpha: number): CanvasFactory => ({
    create: (width, height) => {
      sizes.push([width, height])
      return {
        getContext: () => ({
          drawImage: (_: unknown, ...a: number[]) => draws.push(a),
          getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(alpha) }),
        }),
      } as unknown as HTMLCanvasElement
    },
    toBlob: async () => new Blob(['png']),
  })
  const options = { detect: detectOptions(DEFAULT_SETTINGS), padding: 24, masterSize: 448, marginPct: 4 }
  const run = (rect: Rect, alpha: number, extra = {}) => {
    draws.length = sizes.length = 0
    return processCell({} as ImageSource, 1920, 1080, { index: 0, rect, native: true, ...extra }, options, factory(alpha))
  }
  const whole = { x: 0, y: 0, w: 1920, h: 1080 }

  it('an opaque 1920×1080 image comes out 1920×1080', async () => {
    expect(await run(whole, 255)).toMatchObject({ empty: false, mode: 'native', bbox: whole, width: 1920, height: 1080, reduced: false })
    expect(sizes.at(-1)).toEqual([1920, 1080])
    expect(draws.at(-1)).toEqual([0, 0, 1920, 1080, 0, 0, 1920, 1080])
  })
  it('reuses the uploaded PNG when nothing is cut', async () => {
    const r = await run(whole, 255, { reuseFile: true })
    expect(r).toMatchObject({ wholeFile: true, width: 1920, height: 1080 })
    expect(r.blob).toBeUndefined()
  })
  it('never reads outside the cell, honours a manual crop, flags empty cells', async () => {
    const cell = { x: 100, y: 100, w: 300, h: 200 }
    expect((await run(cell, 255, { reuseFile: true })).bbox).toEqual(cell)
    expect(draws.every(([x, y, w, h]) => x >= 100 && y >= 100 && x + w <= 400 && y + h <= 300)).toBe(true)
    const crop = { x: 10, y: 20, w: 50, h: 40 }
    expect((await run(cell, 255, { crop })).bbox).toEqual(crop)
    expect(await run(cell, 0)).toMatchObject({ empty: true, bbox: null })
  })
})

const line = (id: string, assetType: OrderItem['assetType']) => ({ id, code: id.toUpperCase(), name: `Name ${id}`, notes: '', assetType }) as OrderItem
const orderOf = (...items: OrderItem[]) => ({ id: 'o', items }) as Order
const tpl = (assetType: string) => ({ settings: { assetType } }) as Template

describe('asset types', () => {
  it('uses the type shared by the order', () => {
    expect(resolveAssetType(undefined, orderOf(line('a', 'illustration')))).toBe('illustration')
    expect(resolveAssetType(tpl('Custom Emotes'), orderOf(line('a', 'twitch'), line('b', 'twitch')))).toBe('twitch')
    expect(resolveAssetType(undefined, orderOf(line('a', 'twitch'), line('b', 'illustration')))).toBe('other')
  })
  it('reads the template text, emote and badge words first', () => {
    expect(resolveAssetType(tpl('Illustrations'))).toBe('illustration')
    expect(resolveAssetType(tpl('Twitch Assets'))).toBe('twitch')
    expect(resolveAssetType(tpl('Assets'))).toBe('other')
    expect(resolveAssetType(tpl('Twitch Emotes'))).toBe('emote')
    expect(resolveAssetType(tpl('Emotes & Assets'))).toBe('emote')
    expect(resolveAssetType(tpl('Whatever'))).toBe('emote')
    expect(resolveAssetType()).toBe('emote')
  })
  it('a cell follows its own line in a mixed cart', () => {
    const o = orderOf(line('a', 'emote'), line('b', 'illustration'))
    expect(cellAssetType('a', undefined, o)).toBe('emote')
    expect(cellAssetType('b', undefined, o)).toBe('illustration')
  })
})

describe('finished image without a template', () => {
  it('one native line: a single cell as large as the image, linked to the line', () => {
    const o = orderOf(line('a', 'illustration'))
    const rects = gridRects(1920, 1080, defaultGrid(1920, 1080, true))
    const cells = cellsFromGrid(rects, [], o)
    expect(cells).toHaveLength(1)
    expect(cells[0]).toMatchObject({ rect: { x: 0, y: 0, w: 1920, h: 1080 }, itemId: 'a', code: 'A', name: 'Name a' })
    expect(linkableLines(o)).toEqual([])
    expect(cellsFromGrid(rects, [{ ...cells[0], name: 'Edited' }], o)[0].name).toBe('Edited')
  })
  it('several lines: linked by hand, the link survives a grid change', () => {
    const o = orderOf(line('a', 'illustration'), line('b', 'twitch'))
    const rects = [{ x: 0, y: 0, w: 10, h: 10 }]
    const [c] = cellsFromGrid(rects, [], o)
    expect(c.itemId).toBeUndefined()
    expect(linkableLines(o)).toHaveLength(2)
    expect(cellsFromGrid(rects, [{ ...c, ...linkToLine(o.items[1]) }], o)[0]).toMatchObject({ itemId: 'b', code: 'B' })
  })
  it('emote orders keep the unlinked grid', () => {
    const o = orderOf(line('a', 'emote'))
    expect(cellsFromGrid([{ x: 0, y: 0, w: 10, h: 10 }], [], o)[0]).toMatchObject({ code: 'C01', name: 'cell-1' })
    expect(linkableLines(orderOf(line('a', 'emote'), line('b', 'badge')))).toEqual([])
    expect(defaultGrid(1000, 1000)).toMatchObject({ rows: 2, cols: 3 })
  })
})

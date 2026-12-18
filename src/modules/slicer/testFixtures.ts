/**
 * Synthetic template-shaped RGBA boards for tests (imported only by *.test.ts).
 * 2×2 grid of 100px white cells on lavender, labels above the cells, with drawings:
 *  cell 0: dark outline enclosing a near-white fill + a stroke crossing the right cell edge
 *  cell 1: small off-center blob
 *  cell 2: empty
 *  cell 3: blob + a 2×2 noise speck
 */
import type { RGB, Rect } from './core'

export const LAVENDER: RGB = [216, 212, 250]
export const WHITE: RGB = [255, 255, 255]
export const INK: RGB = [40, 30, 60]
export const NEAR_WHITE: RGB = [246, 245, 248]

export const BOARD = { width: 260, height: 260, margin: 20, gap: 20, cell: 100 }

export const CELLS: Rect[] = [
  { x: 20, y: 20, w: 100, h: 100 },
  { x: 140, y: 20, w: 100, h: 100 },
  { x: 20, y: 140, w: 100, h: 100 },
  { x: 140, y: 140, w: 100, h: 100 },
]

/** Expected drawn bboxes in image px (null = empty). */
export const EXPECTED: (Rect | null)[] = [
  { x: 30, y: 30, w: 93, h: 50 },
  { x: 210, y: 25, w: 20, h: 20 },
  null,
  { x: 150, y: 150, w: 30, h: 30 },
]

export interface Buffer {
  data: Uint8ClampedArray
  width: number
  height: number
}

export function fillRect(b: Buffer, r: Rect, rgb: RGB, a = 255) {
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++) {
      if (x < 0 || y < 0 || x >= b.width || y >= b.height) continue
      const i = (y * b.width + x) * 4
      b.data[i] = rgb[0]
      b.data[i + 1] = rgb[1]
      b.data[i + 2] = rgb[2]
      b.data[i + 3] = a
    }
}

function paintDrawings(b: Buffer) {
  // cell 0: outline square 30..79 (3px) with near-white enclosed fill
  fillRect(b, { x: 30, y: 30, w: 50, h: 50 }, INK)
  fillRect(b, { x: 33, y: 33, w: 44, h: 44 }, NEAR_WHITE)
  // stroke from the square crossing the cell's right edge (x=120) by 3px
  fillRect(b, { x: 80, y: 50, w: 43, h: 3 }, INK)
  // cell 1: off-center blob
  fillRect(b, { x: 210, y: 25, w: 20, h: 20 }, [200, 40, 60])
  // cell 3: blob + noise speck
  fillRect(b, { x: 150, y: 150, w: 30, h: 30 }, [40, 120, 200])
  fillRect(b, { x: 220, y: 220, w: 2, h: 2 }, INK)
}

/** Flattened export: template visible (lavender bg, white cells, labels) + drawings. */
export function flattenedBoard(): Buffer {
  const b: Buffer = { data: new Uint8ClampedArray(BOARD.width * BOARD.height * 4), width: BOARD.width, height: BOARD.height }
  fillRect(b, { x: 0, y: 0, w: b.width, h: b.height }, LAVENDER)
  for (const c of CELLS) {
    fillRect(b, c, WHITE)
    // label text above the cell (outside the cell rect)
    fillRect(b, { x: c.x + 5, y: c.y - 12, w: 30, h: 6 }, INK)
  }
  paintDrawings(b)
  return b
}

/** Alpha export: template layer hidden → only drawings are opaque. */
export function alphaBoard(): Buffer {
  const b: Buffer = { data: new Uint8ClampedArray(BOARD.width * BOARD.height * 4), width: BOARD.width, height: BOARD.height }
  paintDrawings(b)
  return b
}

/** Copy a region (like getImageData on cell rect + padding). */
export function crop(b: Buffer, r: Rect): Buffer {
  const out: Buffer = { data: new Uint8ClampedArray(r.w * r.h * 4), width: r.w, height: r.h }
  for (let y = 0; y < r.h; y++) {
    const src = ((r.y + y) * b.width + r.x) * 4
    out.data.set(b.data.subarray(src, src + r.w * 4), y * r.w * 4)
  }
  return out
}

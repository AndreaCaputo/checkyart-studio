import type { PortfolioImages } from '@/db/repos'
import { bitmapSize, canvasToBlob, createCanvas, loadBitmap } from './image'

export const DISPLAY_SIDE = 2400
export const THUMB_SIDE = 600
/** Transparent copies where WebP is missing (Safari): over this weight they are redrawn smaller. */
export const MAX_PNG_BYTES = 2 * 1024 * 1024
const PNG_SIDES = [1400, 1000]
/** Animated files are stored untouched, so they need a limit. */
export const MAX_ANIMATED_BYTES = 15 * 1024 * 1024

export type PortfolioImageProblem = 'unreadable' | 'tooBig'
export class PortfolioImageError extends Error {
  problem: PortfolioImageProblem
  constructor(problem: PortfolioImageProblem) {
    super(problem)
    this.problem = problem
  }
}

/** Longest side at most `max`, never enlarged. */
export function fitWithin(w: number, h: number, max: number) {
  const k = Math.min(1, max / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }
}

const has = (b: Uint8Array, text: string, from = 0, to = b.length) => {
  const end = Math.min(to, b.length) - text.length
  outer: for (let i = from; i <= end; i++) {
    for (let j = 0; j < text.length; j++) if (b[i + j] !== text.charCodeAt(j)) continue outer
    return true
  }
  return false
}

/** GIF, animated WebP or animated PNG: redrawing them would keep only the first frame. */
export function isAnimated(head: Uint8Array): boolean {
  if (has(head, 'GIF8', 0, 4)) return true
  if (has(head, 'WEBP', 8, 12)) return has(head, 'ANIM', 12, 64)
  if (has(head, 'PNG', 1, 4)) return has(head, 'acTL', 8)
  return false
}

type Drawable = Awaited<ReturnType<typeof loadBitmap>>

/** Draws at most `side` px, runs `use`, then frees the canvas: Safari has little memory for them. */
async function withCanvas<T>(src: Drawable, side: number, use: (c: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => Promise<T>): Promise<T> {
  const s = bitmapSize(src)
  const size = fitWithin(s.width, s.height, side)
  const canvas = createCanvas(size.width, size.height)
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: side === THUMB_SIDE })!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src, 0, 0, size.width, size.height)
    return await use(canvas, ctx)
  } finally {
    canvas.width = canvas.height = 0
  }
}

function isTransparent(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const { data } = ctx.getImageData(0, 0, w, h)
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
  return false
}

/** WebP where supported; Safari answers with PNG, so opaque images fall back to JPEG there. */
async function encode(canvas: HTMLCanvasElement, transparent: boolean) {
  const { width, height } = canvas
  const webp = await canvasToBlob(canvas, 'image/webp', 0.9)
  const blob = webp.type === 'image/webp' || transparent ? webp : await canvasToBlob(canvas, 'image/jpeg', 0.9)
  return { blob, width, height }
}

/** One light still copy, for the profile photo and the banner. */
export async function prepareProfileImage(file: Blob, name: string, side: number) {
  let src: Drawable
  try {
    src = await loadBitmap(file)
  } catch {
    throw new PortfolioImageError('unreadable')
  }
  try {
    const copy = await withCanvas(src, side, async (c, ctx) => encode(c, isTransparent(ctx, c.width, c.height)))
    return { name, ...copy }
  } finally {
    if ('close' in src) src.close()
  }
}

/**
 * Light copies of an artwork for the portfolio. Full-size originals would soon make the
 * backup too large to restore on an iPad; redrawing also drops hidden data such as GPS.
 */
export async function preparePortfolioImage(file: Blob, name: string): Promise<PortfolioImages> {
  const animated = isAnimated(new Uint8Array(await file.slice(0, 65536).arrayBuffer()))
  if (animated && file.size > MAX_ANIMATED_BYTES) throw new PortfolioImageError('tooBig')
  let src: Drawable
  try {
    src = await loadBitmap(file)
  } catch {
    throw new PortfolioImageError('unreadable')
  }
  try {
    const full = bitmapSize(src)
    if (!full.width || !full.height) throw new PortfolioImageError('unreadable')
    const { transparent, thumb } = await withCanvas(src, THUMB_SIDE, async (c, ctx) => {
      const transparent = isTransparent(ctx, c.width, c.height)
      return { transparent, thumb: await encode(c, transparent) }
    })
    if (animated) return { name, thumb, display: { blob: file, ...full } }
    const at = (side: number) => withCanvas(src, side, (c) => encode(c, transparent))
    let display = await at(DISPLAY_SIDE)
    // Only PNG (transparent, no WebP) gets this heavy: a smaller copy keeps the backup light.
    for (const side of PNG_SIDES) {
      if (display.blob.type !== 'image/png' || display.blob.size <= MAX_PNG_BYTES) break
      if (side < Math.max(display.width, display.height)) display = await at(side)
    }
    return { name, thumb, display }
  } finally {
    if ('close' in src) src.close()
  }
}

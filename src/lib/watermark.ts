import { bitmapSize, canvasToBlob, createCanvas, loadBitmap } from './image'
import { fitWithin } from './portfolioImage'
import type { Strength, Watermark } from './showcase'

const ALPHA: Record<Strength, number> = { light: 0.28, medium: 0.42, strong: 0.6 }
/** Under transparent drawings. Opaque on purpose: text over empty areas would be trivial to erase. */
const PAPER = '#f1edfd'
const FONT = '"Plus Jakarta Sans Variable", system-ui, sans-serif'

/** Repeats the text along the diagonal, over the whole picture. */
export function drawWatermark(ctx: CanvasRenderingContext2D, width: number, height: number, { text, strength }: Watermark) {
  const size = Math.max(10, Math.round(Math.max(width, height) * 0.048))
  const alpha = ALPHA[strength]
  ctx.save()
  ctx.font = `700 ${size}px ${FONT}`
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(1, size * 0.09)
  // White with a dark edge: readable on light and on dark drawings alike.
  ctx.fillStyle = `rgba(255,255,255,${alpha})`
  ctx.strokeStyle = `rgba(35,28,55,${alpha * 0.75})`
  ctx.translate(width / 2, height / 2)
  ctx.rotate(-Math.PI / 6)
  const reach = Math.hypot(width, height) / 2
  const stepX = ctx.measureText(text).width + size * 1.6
  const stepY = size * 2.7
  const rows = Math.ceil(reach / stepY)
  const cols = Math.ceil(reach / stepX) + 1
  for (let r = -rows; r <= rows; r++) {
    const shift = r % 2 ? stepX / 2 : 0 // staggered, so no clean band is left to crop
    for (let c = -cols; c <= cols; c++) {
      ctx.strokeText(text, c * stepX + shift, r * stepY)
      ctx.fillText(text, c * stepX + shift, r * stepY)
    }
  }
  ctx.restore()
}

/** A signed JPEG at most `side` px wide or tall. Animated files become a still picture. */
export async function signedCopy(file: Blob, side: number, mark: Watermark): Promise<Blob> {
  if (!mark.text.trim()) throw new Error('watermark')
  await document.fonts?.load(`700 20px ${FONT}`, mark.text).catch(() => {})
  return jpegCopy(file, side, (ctx, width, height) => drawWatermark(ctx, width, height, mark))
}

/** Drawn large on a transparent background, signed only over the drawing, then made small. */
export async function chatCopy(file: Blob, side: number, mark: Watermark): Promise<Blob> {
  if (!mark.text.trim()) throw new Error('watermark')
  await document.fonts?.load(`700 20px ${FONT}`, mark.text).catch(() => {})
  const src = await loadBitmap(file)
  const full = bitmapSize(src)
  const big = fitWithin(full.width, full.height, side * 8)
  const small = fitWithin(full.width, full.height, side)
  const work = createCanvas(big.width, big.height)
  const canvas = createCanvas(small.width, small.height)
  try {
    const ctx = work.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src, 0, 0, big.width, big.height)
    ctx.globalCompositeOperation = 'source-atop'
    drawWatermark(ctx, big.width, big.height, mark)
    const out = canvas.getContext('2d')!
    out.imageSmoothingQuality = 'high'
    out.drawImage(work, 0, 0, small.width, small.height)
    return await canvasToBlob(canvas)
  } finally {
    work.width = work.height = canvas.width = canvas.height = 0
    if ('close' in src) src.close()
  }
}

/** Only for the profile photo and the banner: everything else goes out signed. */
export const plainCopy = (file: Blob, side: number) => jpegCopy(file, side)

async function jpegCopy(file: Blob, side: number, finish?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void): Promise<Blob> {
  const src = await loadBitmap(file)
  const full = bitmapSize(src)
  const { width, height } = fitWithin(full.width, full.height, side)
  const canvas = createCanvas(width, height)
  try {
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, width, height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src, 0, 0, width, height)
    finish?.(ctx, width, height)
    return await canvasToBlob(canvas, 'image/jpeg', 0.84)
  } finally {
    canvas.width = canvas.height = 0 // Safari has little memory for canvases
    if ('close' in src) src.close()
  }
}

/**
 * Canvas pipeline shared by the Web Worker (OffscreenCanvas) and the main-thread
 * fallback (HTMLCanvasElement). Reads pixels PER CELL (cell rect + padding), never
 * one full-image buffer, so big Procreate boards stay within iPad memory limits.
 */
import { t } from '@/i18n'
import {
  applyMask,
  averageColor,
  clampRect,
  computePlacement,
  detectCell,
  expandRect,
  nativeSize,
  roundNearest,
  roundOut,
  transparentFraction,
  trimTransparent,
  unionRect,
  type DetectOptions,
  type RGB,
  type Rect,
} from './core'

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas
type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export interface CanvasFactory {
  create(w: number, h: number): AnyCanvas
  toBlob(c: AnyCanvas): Promise<Blob>
}

export const offscreenFactory: CanvasFactory = {
  create: (w, h) => new OffscreenCanvas(w, h),
  toBlob: (c) => (c as OffscreenCanvas).convertToBlob({ type: 'image/png' }),
}

export const domFactory: CanvasFactory = {
  create: (w, h) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  },
  toBlob: (c) =>
    new Promise((resolve, reject) =>
      (c as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error(t('slicer.pipeline.pngFailed')))), 'image/png'),
    ),
}

export type ImageSource = ImageBitmap | HTMLImageElement

function ctx2d(c: AnyCanvas): Ctx2D {
  const ctx = c.getContext('2d', { willReadFrequently: true }) as Ctx2D | null
  if (!ctx) throw new Error(t('slicer.pipeline.noCanvas'))
  return ctx
}

export interface CellJob {
  index: number
  /** Cell rect in image px. */
  rect: Rect
  /** Optional manual crop (image px) replacing the detected bbox. */
  crop?: Rect
  zoom?: number
  offsetX?: number
  offsetY?: number
  /** Crop only: original pixels and proportions, no background removal, no square master. */
  native?: boolean
  /** Native: the uploaded file is a PNG, so a crop of the whole image can reuse it. */
  reuseFile?: boolean
}

export interface SliceOptions {
  detect: DetectOptions
  /** Outward scan padding in image px, so strokes crossing the cell edge are not cut. */
  padding: number
  masterSize: number
  marginPct: number
}

export interface CellResult {
  index: number
  empty: boolean
  mode: 'alpha' | 'flattened' | 'native'
  /** Drawn bbox (or manual crop) in image px. */
  bbox: Rect | null
  blob?: Blob
  removedComponents: number
  /** Native: output size, and whether it had to be reduced to fit the canvas limits. */
  width?: number
  height?: number
  reduced?: boolean
  /** Native: nothing was cut, the uploaded file is the result (no blob here). */
  wholeFile?: boolean
}

/** Read the pixels of a region of the source (one small canvas per call). */
export function readRegion(source: ImageSource, region: Rect, f: CanvasFactory): ImageData {
  const c = f.create(region.w, region.h)
  const ctx = ctx2d(c)
  ctx.drawImage(source, region.x, region.y, region.w, region.h, 0, 0, region.w, region.h)
  return ctx.getImageData(0, 0, region.w, region.h)
}

/** Draw `src` region into dst with progressive halving for good downscale quality. */
function drawScaled(dst: Ctx2D, src: AnyCanvas, s: Rect, d: { dx: number; dy: number; dw: number; dh: number }, f: CanvasFactory) {
  let cur: AnyCanvas = src
  let cs = s
  while (cs.w / 2 > d.dw && cs.h / 2 > d.dh) {
    const w = Math.max(1, Math.ceil(cs.w / 2))
    const h = Math.max(1, Math.ceil(cs.h / 2))
    const next = f.create(w, h)
    const nctx = ctx2d(next)
    nctx.imageSmoothingEnabled = true
    nctx.imageSmoothingQuality = 'high'
    nctx.drawImage(cur, cs.x, cs.y, cs.w, cs.h, 0, 0, w, h)
    cur = next
    cs = { x: 0, y: 0, w, h }
  }
  dst.imageSmoothingEnabled = true
  dst.imageSmoothingQuality = 'high'
  dst.drawImage(cur, cs.x, cs.y, cs.w, cs.h, d.dx, d.dy, d.dw, d.dh)
}

async function processNative(source: ImageSource, imgW: number, imgH: number, job: CellJob, f: CanvasFactory): Promise<CellResult> {
  const empty: CellResult = { index: job.index, empty: true, mode: 'native', bbox: null, removedComponents: 0 }
  const reg = clampRect(roundNearest(job.crop ?? job.rect), imgW, imgH)
  if (!reg) return empty
  const box = trimTransparent(reg.w, reg.h, (y, h) => readRegion(source, { x: reg.x, y: reg.y + y, w: reg.w, h }, f).data)
  if (!box) return empty
  const bbox = job.crop ? reg : { x: reg.x + box.x, y: reg.y + box.y, w: box.w, h: box.h }
  const done = { ...empty, empty: false, bbox }
  if (job.reuseFile && bbox.w === imgW && bbox.h === imgH) return { ...done, width: imgW, height: imgH, wholeFile: true }

  const { w, h, reduced } = nativeSize(bbox.w, bbox.h)
  const out = f.create(w, h)
  const ctx = ctx2d(out)
  ctx.imageSmoothingEnabled = reduced
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, bbox.x, bbox.y, bbox.w, bbox.h, 0, 0, w, h)
  return { ...done, blob: await f.toBlob(out), width: w, height: h, reduced }
}

export async function processCell(
  source: ImageSource,
  imgW: number,
  imgH: number,
  job: CellJob,
  o: SliceOptions,
  f: CanvasFactory,
): Promise<CellResult> {
  if (job.native) return processNative(source, imgW, imgH, job, f)
  let region = expandRect(job.rect, Math.max(0, o.padding))
  if (job.crop) region = unionRect(region, job.crop)
  const reg = clampRect(roundOut(region), imgW, imgH)
  if (!reg) return { index: job.index, empty: true, mode: 'alpha', bbox: null, removedComponents: 0 }

  const img = readRegion(source, reg, f)
  const local: Rect = { x: job.rect.x - reg.x, y: job.rect.y - reg.y, w: job.rect.w, h: job.rect.h }
  const det = detectCell(img.data, reg.w, reg.h, local, o.detect)

  let bbox = det.bbox
  if (job.crop) {
    bbox = clampRect(roundOut({ x: job.crop.x - reg.x, y: job.crop.y - reg.y, w: job.crop.w, h: job.crop.h }), reg.w, reg.h)
  }
  if (!bbox) return { index: job.index, empty: true, mode: det.mode, bbox: null, removedComponents: det.removedComponents }

  applyMask(img.data, det.mask, det.mode === 'flattened' ? det.colors : [])
  const cut = f.create(reg.w, reg.h)
  ctx2d(cut).putImageData(img, 0, 0)

  const p = computePlacement(bbox.w, bbox.h, {
    masterSize: o.masterSize,
    marginPct: o.marginPct,
    zoom: job.zoom,
    offsetX: job.offsetX,
    offsetY: job.offsetY,
  })
  const master = f.create(o.masterSize, o.masterSize)
  drawScaled(ctx2d(master), cut, bbox, p, f)
  const blob = await f.toBlob(master)
  return {
    index: job.index,
    empty: false,
    mode: det.mode,
    bbox: { x: bbox.x + reg.x, y: bbox.y + reg.y, w: bbox.w, h: bbox.h },
    blob,
    removedComponents: det.removedComponents,
  }
}

export interface SampleResult {
  rgb: RGB
  alpha: number
}

/** Average colour/alpha of small rects (template verification). */
export function sampleRects(source: ImageSource, imgW: number, imgH: number, rects: Rect[], f: CanvasFactory): SampleResult[] {
  return rects.map((r) => {
    const reg = clampRect(roundOut(r), imgW, imgH)
    if (!reg) return { rgb: [0, 0, 0] as RGB, alpha: 0 }
    const img = readRegion(source, reg, f)
    return averageColor(img.data, reg.w, { x: 0, y: 0, w: reg.w, h: reg.h })
  })
}

/** Fraction of transparent pixels in the given rects (sampled on a downscaled copy). */
export function transparencyOf(source: ImageSource, imgW: number, imgH: number, rects: Rect[], f: CanvasFactory): number[] {
  return rects.map((r) => {
    const reg = clampRect(roundOut(r), imgW, imgH)
    if (!reg) return 0
    const k = Math.min(1, 128 / Math.max(reg.w, reg.h))
    const w = Math.max(1, Math.round(reg.w * k))
    const h = Math.max(1, Math.round(reg.h * k))
    const c = f.create(w, h)
    const ctx = ctx2d(c)
    ctx.drawImage(source, reg.x, reg.y, reg.w, reg.h, 0, 0, w, h)
    const d = ctx.getImageData(0, 0, w, h).data
    return transparentFraction(d, w, { x: 0, y: 0, w, h })
  })
}

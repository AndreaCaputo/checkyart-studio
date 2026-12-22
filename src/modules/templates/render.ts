/**
 * Canvas renderer for template boards. Same function for preview (scaled small canvas)
 * and export (scale 1, full resolution). Never screenshots the DOM.
 */
import type { Platform, Rect, TemplateCell, TemplateSettings } from '@/db/types'
import { bitmapSize, canvasToBlob, createCanvas, loadBitmap } from '@/lib/image'
import { db } from '@/db/db'
import { t } from '@/i18n'

export const DISPLAY_FONT = '"Fraunces Variable", Georgia, serif'
export const SANS_FONT = '"Plus Jakarta Sans Variable", system-ui, sans-serif'

export interface RenderData {
  canvasWidth: number
  canvasHeight: number
  settings: TemplateSettings
  cells: TemplateCell[]
  header: Rect
  footer: Rect
  clientName: string
  platforms: Platform[]
  /** "7 Custom Emotes" */
  assetLabel: string
  /** ["EMOTES: 112 / 56 / 28 PX"] */
  formatLines: string[]
  /** Template code for the footer (placeholder in preview). */
  code: string
}

export type Bitmap = ImageBitmap | HTMLImageElement
export type BitmapMap = Map<string, Bitmap>

let fontsPromise: Promise<void> | null = null
/** Explicitly load the app fonts (document.fonts.ready alone doesn't load unused families). */
export function ensureFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve()
  fontsPromise ??= Promise.all([
    document.fonts.load(`600 64px ${DISPLAY_FONT}`),
    document.fonts.load(`italic 500 64px ${DISPLAY_FONT}`),
    document.fonts.load(`700 64px ${SANS_FONT}`),
    document.fonts.load(`500 64px ${SANS_FONT}`),
  ])
    .then(() => document.fonts.ready)
    .then(() => undefined)
    .catch(() => undefined)
  return fontsPromise
}

/** Load base-pose bitmaps for cells (cached across calls). */
const bitmapCache = new Map<string, Promise<Bitmap | null>>()
export async function loadCellBitmaps(cells: TemplateCell[]): Promise<BitmapMap> {
  const ids = [...new Set(cells.map((c) => c.baseImageFileId).filter((x): x is string => !!x))]
  const out: BitmapMap = new Map()
  await Promise.all(
    ids.map(async (id) => {
      let p = bitmapCache.get(id)
      if (!p) {
        p = db.files.get(id).then((f) => (f ? loadBitmap(f.blob) : null)).catch(() => null)
        bitmapCache.set(id, p)
      }
      const b = await p
      if (b) out.set(id, b)
    }),
  )
  return out
}

/* ---------------- platform glyphs (vector, no external images) ---------------- */

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function drawPlatformIcon(ctx: CanvasRenderingContext2D, p: Platform, x: number, y: number, s: number) {
  ctx.save()
  ctx.translate(x, y)
  if (p === 'twitch') {
    ctx.fillStyle = '#9146FF'
    roundRect(ctx, 0, 0, s, s, s * 0.22)
    ctx.fill()
    // speech bubble
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.moveTo(s * 0.26, s * 0.2)
    ctx.lineTo(s * 0.8, s * 0.2)
    ctx.lineTo(s * 0.8, s * 0.58)
    ctx.lineTo(s * 0.64, s * 0.72)
    ctx.lineTo(s * 0.5, s * 0.72)
    ctx.lineTo(s * 0.4, s * 0.82)
    ctx.lineTo(s * 0.4, s * 0.72)
    ctx.lineTo(s * 0.26, s * 0.72)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#9146FF'
    ctx.fillRect(s * 0.44, s * 0.32, s * 0.07, s * 0.18)
    ctx.fillRect(s * 0.6, s * 0.32, s * 0.07, s * 0.18)
  } else if (p === 'discord') {
    ctx.fillStyle = '#5865F2'
    roundRect(ctx, 0, 0, s, s, s * 0.22)
    ctx.fill()
    // controller-like face
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.moveTo(s * 0.24, s * 0.32)
    ctx.quadraticCurveTo(s * 0.5, s * 0.2, s * 0.76, s * 0.32)
    ctx.quadraticCurveTo(s * 0.86, s * 0.52, s * 0.82, s * 0.72)
    ctx.quadraticCurveTo(s * 0.72, s * 0.8, s * 0.64, s * 0.78)
    ctx.lineTo(s * 0.6, s * 0.7)
    ctx.quadraticCurveTo(s * 0.5, s * 0.73, s * 0.4, s * 0.7)
    ctx.lineTo(s * 0.36, s * 0.78)
    ctx.quadraticCurveTo(s * 0.28, s * 0.8, s * 0.18, s * 0.72)
    ctx.quadraticCurveTo(s * 0.14, s * 0.52, s * 0.24, s * 0.32)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#5865F2'
    for (const ex of [0.39, 0.61]) {
      ctx.beginPath()
      ctx.ellipse(s * ex, s * 0.53, s * 0.06, s * 0.07, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    ctx.fillStyle = '#FF0033'
    roundRect(ctx, 0, s * 0.14, s, s * 0.72, s * 0.2)
    ctx.fill()
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.moveTo(s * 0.4, s * 0.32)
    ctx.lineTo(s * 0.68, s * 0.5)
    ctx.lineTo(s * 0.4, s * 0.68)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

/* ---------------- text helpers ---------------- */

/** Shrink font size until `text` fits `maxW`. Returns the size used. */
function fitText(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, size: number, maxW: number) {
  let px = size
  ctx.font = font(px)
  while (px > 6 && ctx.measureText(text).width > maxW) {
    px = Math.floor(px * 0.92)
    ctx.font = font(px)
  }
  return px
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
  return t + '…'
}

function inkFor(bg: string): { ink: string; soft: string } {
  const m = /^#?([0-9a-f]{6})$/i.exec(bg.trim())
  if (!m) return { ink: '#302B3D', soft: '#5B4C8A' }
  const v = parseInt(m[1], 16)
  const lum = (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255
  return lum > 0.55 ? { ink: '#302B3D', soft: '#5B4C8A' } : { ink: '#FFFFFF', soft: '#EAE6FC' }
}

/** #RRGGBB colours mentioned in a note (drawn as dots after the text). */
export const noteColors = (note: string): string[] => note.match(/#[0-9a-f]{6}(?![0-9a-z])/gi) ?? []

/** Second label line, kept inside labelRect: ellipsized text, then the colour dots if they fit. */
function drawNote(ctx: CanvasRenderingContext2D, note: string, lr: Rect, soft: string) {
  const px = Math.round(lr.h * 0.28)
  const base = lr.y + lr.h * 0.85
  const dot = px * 0.8
  const gap = px * 0.3
  const colors = noteColors(note).slice(0, 6)
  let dotsW = colors.length * (dot + gap)
  if (dotsW > lr.w * 0.4) dotsW = 0 // narrow cell: the hex text is enough
  ctx.textAlign = 'left'
  ctx.fillStyle = soft
  ctx.font = `600 ${px}px ${SANS_FONT}`
  const text = ellipsize(ctx, note, lr.w - dotsW)
  ctx.fillText(text, lr.x, base)
  if (!dotsW) return
  let x = lr.x + ctx.measureText(text).width + gap
  ctx.strokeStyle = soft // outline keeps dots visible on a similar background
  ctx.lineWidth = Math.max(1, px * 0.08)
  for (const color of colors) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x + dot / 2, base - px * 0.35, dot / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    x += dot + gap
  }
}

/* ---------------- main render ---------------- */

export function renderTemplate(ctx: CanvasRenderingContext2D, d: RenderData, bitmaps: BitmapMap, scale = 1) {
  const s = d.settings
  const { ink, soft } = inkFor(s.background)
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // background
  ctx.fillStyle = s.background
  ctx.fillRect(0, 0, d.canvasWidth, d.canvasHeight)

  // header
  const h = d.header
  if (h.h > 0 && h.w > 0) {
    const icon = Math.round(h.h * 0.46)
    const iconGap = Math.round(icon * 0.22)
    const platforms = d.platforms.length ? d.platforms : []
    let x = h.x
    const iconY = h.y + Math.round((h.h - icon) / 2)
    for (const p of platforms) {
      drawPlatformIcon(ctx, p, x, iconY, icon)
      x += icon + iconGap
    }
    if (platforms.length) x += iconGap

    const leftMax = h.w * 0.55 - (x - h.x)
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    ctx.fillStyle = soft
    const eyebrowPx = fitText(ctx, t('templates.render.templateFor'), (px) => `700 ${px}px ${SANS_FONT}`, Math.round(h.h * 0.15), leftMax)
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(eyebrowPx * 0.18)}px`
    ctx.fillText(t('templates.render.templateFor'), x, h.y + h.h * 0.36)
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
    ctx.fillStyle = ink
    const name = d.clientName.trim() || t('templates.render.client')
    fitText(ctx, name, (px) => `600 ${px}px ${DISPLAY_FONT}`, Math.round(h.h * 0.4), leftMax)
    ctx.fillText(name, x, h.y + h.h * 0.78)

    // right side
    const right = h.x + h.w
    const rightMax = h.w * 0.42
    ctx.textAlign = 'right'
    ctx.fillStyle = ink
    fitText(ctx, d.assetLabel, (px) => `italic 500 ${px}px ${DISPLAY_FONT}`, Math.round(h.h * 0.26), rightMax)
    const lines = d.formatLines
    const firstY = lines.length ? h.y + h.h * 0.42 : h.y + h.h * 0.6
    ctx.fillText(d.assetLabel, right, firstY)
    if (lines.length) {
      const avail = h.h * 0.5
      const lineH = Math.min(h.h * 0.17, avail / lines.length)
      ctx.fillStyle = soft
      let px = Math.round(lineH * 0.78)
      for (const l of lines) px = Math.min(px, fitText(ctx, l, (p) => `700 ${p}px ${SANS_FONT}`, px, rightMax))
      ctx.font = `700 ${px}px ${SANS_FONT}`
      lines.forEach((l, i) => ctx.fillText(l, right, firstY + lineH * (i + 1)))
    }
  }

  // cells + labels
  for (const c of d.cells) {
    const r = c.rect
    ctx.fillStyle = s.cellColor
    ctx.fillRect(r.x, r.y, r.w, r.h)

    const b = c.baseImageFileId ? bitmaps.get(c.baseImageFileId) : undefined
    if (b && s.basePoseOpacity > 0) {
      const { width, height } = bitmapSize(b)
      const pad = r.w * 0.04
      const k = Math.min((r.w - 2 * pad) / width, (r.h - 2 * pad) / height)
      const w = width * k
      const hh = height * k
      ctx.globalAlpha = s.basePoseOpacity
      ctx.drawImage(b, r.x + (r.w - w) / 2, r.y + (r.h - hh) / 2, w, hh)
      ctx.globalAlpha = 1
    }

    const lr = c.labelRect
    if (lr.h > 0) {
      // With a note the label holds two lines; without it the layout is unchanged.
      const note = c.note?.trim()
      const base = lr.y + lr.h * (note ? 0.45 : 0.7)
      const codePx = Math.round(lr.h * (note ? 0.38 : 0.42))
      ctx.textAlign = 'left'
      ctx.fillStyle = soft
      ctx.font = `800 ${codePx}px ${SANS_FONT}`
      const code = c.code.trim()
      const codeW = code ? ctx.measureText(code).width : 0
      if (code) ctx.fillText(code, lr.x, base)
      const name = c.name.trim()
      if (name) {
        ctx.fillStyle = ink
        ctx.font = `600 ${Math.round(lr.h * (note ? 0.4 : 0.46))}px ${DISPLAY_FONT}`
        const nx = lr.x + (code ? codeW + codePx * 0.6 : 0)
        ctx.fillText(ellipsize(ctx, name, lr.x + lr.w - nx), nx, base)
      }
      if (note) drawNote(ctx, note, lr, soft)
    }
  }

  // footer
  const f = d.footer
  if (f.h > 0) {
    const base = f.y + f.h * 0.72
    ctx.fillStyle = ink
    ctx.textAlign = 'right'
    ctx.font = `600 ${Math.round(f.h * 0.5)}px ${DISPLAY_FONT}`
    ctx.fillText('@checkyart', f.x + f.w, base)
    ctx.textAlign = 'left'
    ctx.fillStyle = soft
    ctx.font = `600 ${Math.round(f.h * 0.28)}px ${SANS_FONT}`
    ctx.fillText(d.code, f.x, base)
  }
  ctx.restore()
}

/** Full-resolution PNG. */
export async function renderTemplatePng(d: RenderData): Promise<Blob> {
  await ensureFonts()
  const bitmaps = await loadCellBitmaps(d.cells)
  const canvas = createCanvas(d.canvasWidth, d.canvasHeight)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t('templates.render.noCanvas'))
  renderTemplate(ctx, d, bitmaps, 1)
  const blob = await canvasToBlob(canvas)
  canvas.width = canvas.height = 0 // free memory on iPad
  return blob
}

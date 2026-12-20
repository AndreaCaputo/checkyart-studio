/** Canvas renderer for the Preview Generator. Draws in logical W×H units, scaled by `pixelRatio`. */
import { t } from '@/i18n'
import { chatStripLayout, layoutAssets, seededRandom, type Box, type LayoutMode } from './layout'
import type { BackgroundSpec } from './presets'

export type Bitmap = ImageBitmap | HTMLImageElement

export interface PreviewAsset {
  key: string
  name: string
  bitmap?: Bitmap
}

export interface PreviewOptions {
  width: number
  height: number
  layout: LayoutMode
  showLabels: boolean
  chatMock: boolean
  clientName: string
  title: string
  background: BackgroundSpec
  pattern: boolean
  watermark: boolean
}

const DISPLAY = `"Fraunces Variable", Georgia, serif`
const SANS = `"Plus Jakarta Sans Variable", system-ui, sans-serif`

let fontsPromise: Promise<void> | undefined
export function ensureFonts(): Promise<void> {
  fontsPromise ??= (async () => {
    try {
      await Promise.all([
        document.fonts.load(`600 40px ${DISPLAY}`),
        document.fonts.load(`600 20px ${SANS}`),
        document.fonts.load(`800 20px ${SANS}`),
      ])
      await document.fonts.ready
    } catch {
      /* fall back to system fonts */
    }
  })()
  return fontsPromise
}

let logoPromise: Promise<HTMLImageElement | null> | undefined
export function loadLogo(): Promise<HTMLImageElement | null> {
  logoPromise ??= new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = `${import.meta.env.BASE_URL}favicon.svg`
  })
  return logoPromise
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** Shrink the font size until `text` fits `maxW`. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: string, family: string, size: number, maxW: number): number {
  let s = size
  ctx.font = `${weight} ${s}px ${family}`
  const w = ctx.measureText(text).width
  if (w > maxW && w > 0) s = Math.max(8, Math.floor((size * maxW) / w))
  ctx.font = `${weight} ${s}px ${family}`
  return s
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i - Math.PI / 2
    const rad = i % 2 === 0 ? r : r * 0.28
    const px = cx + Math.cos(ang) * rad
    const py = cy + Math.sin(ang) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
}

function drawPattern(ctx: CanvasRenderingContext2D, W: number, H: number, dark: boolean) {
  const rnd = seededRandom(1337)
  const count = Math.round((W * H) / 26000)
  const m = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = dark ? '#FFFFFF' : '#8E7CC9'
  for (let i = 0; i < count; i++) {
    const x = rnd() * W
    const y = rnd() * H
    const big = rnd() > 0.7
    ctx.globalAlpha = (dark ? 0.1 : 0.14) + rnd() * 0.1
    if (rnd() > 0.45) star(ctx, x, y, m * (big ? 0.014 : 0.008))
    else {
      ctx.beginPath()
      ctx.arc(x, y, m * (big ? 0.006 : 0.003), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

function drawWatermark(ctx: CanvasRenderingContext2D, W: number, H: number, dark: boolean) {
  const text = '@checkyart'
  const size = Math.max(18, Math.min(W, H) * 0.05)
  ctx.save()
  ctx.translate(W / 2, H / 2)
  ctx.rotate((-30 * Math.PI) / 180)
  ctx.font = `800 ${size}px ${SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const tw = ctx.measureText(text).width
  const stepX = tw * 1.7
  const stepY = size * 3.6
  const reach = Math.hypot(W, H) / 2 + stepX
  ctx.globalAlpha = 0.17
  ctx.fillStyle = dark ? '#FFFFFF' : '#3B2F66'
  let row = 0
  for (let y = -reach; y <= reach; y += stepY, row++) {
    const off = row % 2 ? stepX / 2 : 0
    for (let x = -reach + off; x <= reach; x += stepX) ctx.fillText(text, x, y)
  }
  ctx.restore()
}

export async function renderPreview(
  canvas: HTMLCanvasElement,
  opts: PreviewOptions,
  assets: PreviewAsset[],
  chatAssetKey?: string,
  pixelRatio = 1,
): Promise<void> {
  await ensureFonts()
  const logo = await loadLogo()
  const W = opts.width
  const H = opts.height
  canvas.width = Math.max(1, Math.round(W * pixelRatio))
  canvas.height = Math.max(1, Math.round(H * pixelRatio))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t('preview.render.noCanvas'))
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
  ctx.imageSmoothingQuality = 'high'

  const dark = opts.background.dark
  const m = Math.min(W, H)
  const ink = dark ? '#F4F0FF' : '#2A2540'
  const soft = dark ? 'rgba(244,240,255,0.72)' : '#6B6488'
  const accent = dark ? '#E4DCFF' : '#5B4A94'

  // Background
  const [c1, c2] = opts.background.colors
  if (c1 === c2) ctx.fillStyle = c1
  else {
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
    g.addColorStop(0, c1)
    g.addColorStop(1, c2)
    ctx.fillStyle = g
  }
  ctx.fillRect(0, 0, W, H)
  if (opts.pattern) drawPattern(ctx, W, H, dark)

  // Header
  const pad = Math.round(m * 0.05)
  const logoH = Math.round(m * 0.05)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  let lx = pad
  if (logo) {
    ctx.drawImage(logo, pad, pad, logoH, logoH)
    lx += logoH + logoH * 0.3
  }
  ctx.fillStyle = accent
  const brandSize = fitFont(ctx, 'Checkyart', '600', DISPLAY, logoH * 0.62, W * 0.3)
  ctx.fillText('Checkyart', lx, pad + logoH / 2)
  void brandSize

  const client = opts.clientName.trim()
  const title = opts.title.trim()
  const landscape = W / H > 1.3
  const clientLine = client ? t('preview.render.for', { client }) : ''
  let headerBottom = pad + logoH

  if (title || clientLine) {
    const brandRight = lx + ctx.measureText('Checkyart').width
    if (landscape) {
      // Title block on the right of the same row.
      const maxW = W - pad * 2 - (brandRight - pad) - pad
      ctx.textAlign = 'right'
      let y = pad + logoH / 2
      if (title && clientLine) y = pad + logoH * 0.2
      let bottom = pad + logoH
      if (title) {
        ctx.fillStyle = ink
        const s = fitFont(ctx, title, '600', DISPLAY, m * 0.062, maxW)
        const ty = title && clientLine ? pad + s * 0.55 : pad + logoH / 2
        ctx.fillText(title, W - pad, ty)
        y = ty + s * 0.85
        bottom = Math.max(bottom, ty + s * 0.55)
      }
      if (clientLine) {
        ctx.fillStyle = soft
        const s = fitFont(ctx, clientLine, '600', SANS, m * 0.03, maxW)
        const cy = title ? y + s * 0.6 : pad + logoH / 2
        ctx.fillText(clientLine, W - pad, cy)
        bottom = Math.max(bottom, cy + s * 0.6)
      }
      headerBottom = bottom
    } else {
      ctx.textAlign = 'center'
      let y = pad + logoH + m * 0.04
      if (title) {
        ctx.fillStyle = ink
        const s = fitFont(ctx, title, '600', DISPLAY, m * 0.066, W - pad * 2)
        ctx.fillText(title, W / 2, y + s * 0.5)
        y += s * 1.05
      }
      if (clientLine) {
        ctx.fillStyle = soft
        const s = fitFont(ctx, clientLine, '600', SANS, m * 0.032, W - pad * 2)
        ctx.fillText(clientLine, W / 2, y + s * 0.5)
        y += s * 1.1
      }
      headerBottom = y
    }
  }
  ctx.textAlign = 'left'

  // Chat mock strip (reserve height at the bottom)
  const k = Math.min(1.5, Math.max(0.45, m / 1080))
  const chatAsset = opts.chatMock ? assets.find((a) => a.key === chatAssetKey) ?? assets[0] : undefined
  const strip = chatAsset ? chatStripLayout(k) : undefined
  const stripGap = strip ? pad * 0.6 : 0
  const stripH = strip ? strip.height + stripGap : 0

  // Content area
  const top = headerBottom + pad * 0.7
  const content: Box = { x: pad, y: top, w: W - pad * 2, h: Math.max(10, H - top - pad - stripH) }
  const labelH = opts.showLabels ? Math.round(m * 0.045) : 0
  const gap = Math.round(m * 0.025)
  const rects = layoutAssets(opts.layout, assets.length, content, gap, labelH)

  assets.forEach((a, i) => {
    const r = rects[i]
    if (!r || r.w <= 0) return
    // soft card
    ctx.save()
    ctx.shadowColor = dark ? 'rgba(0,0,0,0.3)' : 'rgba(80,60,140,0.16)'
    ctx.shadowBlur = r.w * 0.06
    ctx.shadowOffsetY = r.w * 0.02
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.7)'
    roundRect(ctx, r.x, r.y, r.w, r.h, r.w * 0.09)
    ctx.fill()
    ctx.restore()
    if (a.bitmap) {
      const bw = 'naturalWidth' in a.bitmap ? a.bitmap.naturalWidth : a.bitmap.width
      const bh = 'naturalHeight' in a.bitmap ? a.bitmap.naturalHeight : a.bitmap.height
      const inset = r.w * 0.06
      const s = Math.min((r.w - inset * 2) / bw, (r.h - inset * 2) / bh)
      ctx.drawImage(a.bitmap, r.x + (r.w - bw * s) / 2, r.y + (r.h - bh * s) / 2, bw * s, bh * s)
    }
    if (opts.showLabels && a.name) {
      ctx.fillStyle = ink
      ctx.textAlign = 'center'
      fitFont(ctx, a.name, '600', SANS, Math.max(10, labelH * 0.5), r.w)
      ctx.fillText(a.name, r.x + r.w / 2, r.y + r.h + labelH * 0.55)
      ctx.textAlign = 'left'
    }
  })

  if (strip && chatAsset?.bitmap) {
    const px = (W - strip.width) / 2
    const py = H - pad - strip.height
    ctx.save()
    ctx.fillStyle = '#18181B'
    roundRect(ctx, px, py, strip.width, strip.height, 18 * k)
    ctx.fill()
    ctx.restore()
    const bw = 'naturalWidth' in chatAsset.bitmap ? chatAsset.bitmap.naturalWidth : chatAsset.bitmap.width
    const bh = 'naturalHeight' in chatAsset.bitmap ? chatAsset.bitmap.naturalHeight : chatAsset.bitmap.height
    ctx.textAlign = 'center'
    for (const it of strip.items) {
      const s = Math.min(it.w / bw, it.h / bh)
      ctx.drawImage(chatAsset.bitmap, px + it.x + (it.w - bw * s) / 2, py + it.y + (it.h - bh * s) / 2, bw * s, bh * s)
      ctx.fillStyle = 'rgba(255,255,255,0.55)'
      ctx.font = `600 ${13 * k}px ${SANS}`
      ctx.fillText(`${it.size}px`, px + it.x + it.w / 2, py + strip.height - 15 * k)
    }
    ctx.textAlign = 'left'
  }

  if (opts.watermark) drawWatermark(ctx, W, H, dark)
}

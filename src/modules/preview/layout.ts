/** Pure layout math for the Preview Generator (no DOM, no canvas). */

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export type LayoutMode = 'grid' | 'row' | 'showcase'

/** Largest rect with the source aspect ratio that fits (contain) in `box`, centered. */
export function fitInto(srcW: number, srcH: number, box: Box): Box {
  if (srcW <= 0 || srcH <= 0 || box.w <= 0 || box.h <= 0) return { x: box.x, y: box.y, w: 0, h: 0 }
  const s = Math.min(box.w / srcW, box.h / srcH)
  const w = srcW * s
  const h = srcH * s
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }
}

export interface GridPlan {
  cols: number
  rows: number
  /** Side of each square art cell. */
  size: number
}

/** Pick the column count that maximizes the art size (ties → most balanced). */
export function gridPlan(n: number, boxW: number, boxH: number, gap: number, labelH: number, forceCols?: number): GridPlan {
  if (n <= 0) return { cols: 0, rows: 0, size: 0 }
  const evaluate = (c: number): GridPlan => {
    const r = Math.ceil(n / c)
    const s = Math.min((boxW - gap * (c - 1)) / c, (boxH - gap * (r - 1)) / r - labelH)
    return { cols: c, rows: r, size: Math.max(0, s) }
  }
  if (forceCols) return evaluate(Math.min(Math.max(1, Math.floor(forceCols)), n))
  let best = evaluate(1)
  for (let c = 2; c <= n; c++) {
    const p = evaluate(c)
    const eps = 1e-6
    if (p.size > best.size + eps || (Math.abs(p.size - best.size) <= eps && p.cols * p.rows - n < best.cols * best.rows - n)) {
      best = p
    }
  }
  return best
}

export interface GridOptions {
  cols?: number
  maxSize?: number
}

/** Square art rects for a balanced grid; the last (partial) row is centered. Each cell also reserves `labelH` below. */
export function layoutGrid(n: number, box: Box, gap: number, labelH: number, opts: GridOptions = {}): Box[] {
  if (n <= 0) return []
  const plan = gridPlan(n, box.w, box.h, gap, labelH, opts.cols)
  const size = opts.maxSize ? Math.min(plan.size, opts.maxSize) : plan.size
  const totalH = plan.rows * (size + labelH) + gap * (plan.rows - 1)
  const y0 = box.y + (box.h - totalH) / 2
  const out: Box[] = []
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / plan.cols)
    const col = i % plan.cols
    const inRow = row < plan.rows - 1 ? plan.cols : n - (plan.rows - 1) * plan.cols
    const rowW = inRow * size + gap * (inRow - 1)
    const x0 = box.x + (box.w - rowW) / 2
    out.push({ x: x0 + col * (size + gap), y: y0 + row * (size + labelH + gap), w: size, h: size })
  }
  return out
}

/** Everything on a single row. */
export function layoutRow(n: number, box: Box, gap: number, labelH: number, maxSize?: number): Box[] {
  return layoutGrid(n, box, gap, labelH, { cols: Math.max(1, n), maxSize })
}

/** One big hero + the rest as a small grid beside (landscape) or below (portrait). */
export function layoutShowcase(n: number, box: Box, gap: number, labelH: number): Box[] {
  if (n <= 0) return []
  if (n === 1) return layoutGrid(1, box, gap, labelH)
  const landscape = box.w >= box.h
  const split = 0.56
  const heroRegion: Box = landscape
    ? { x: box.x, y: box.y, w: box.w * split - gap, h: box.h }
    : { x: box.x, y: box.y, w: box.w, h: box.h * split - gap }
  const restRegion: Box = landscape
    ? { x: box.x + box.w * split + gap, y: box.y, w: box.w * (1 - split) - gap, h: box.h }
    : { x: box.x, y: box.y + box.h * split + gap, w: box.w, h: box.h * (1 - split) - gap }
  const heroSize = Math.max(0, Math.min(heroRegion.w, heroRegion.h - labelH))
  const hero: Box = {
    x: heroRegion.x + (heroRegion.w - heroSize) / 2,
    y: heroRegion.y + (heroRegion.h - (heroSize + labelH)) / 2,
    w: heroSize,
    h: heroSize,
  }
  const rest = layoutGrid(n - 1, restRegion, gap, labelH, { maxSize: heroSize * 0.6 })
  return [hero, ...rest]
}

export function layoutAssets(mode: LayoutMode, n: number, box: Box, gap: number, labelH: number): Box[] {
  const cap = Math.min(box.w, box.h) * 0.8
  switch (mode) {
    case 'row':
      return layoutRow(n, box, gap, labelH, cap)
    case 'showcase':
      return layoutShowcase(n, box, gap, labelH)
    default:
      return layoutGrid(n, box, gap, labelH, { maxSize: cap })
  }
}

export const CHAT_SIZES = [112, 56, 28] as const

export interface ChatStrip {
  /** Size of the dark panel. */
  width: number
  height: number
  /** Emote rects, relative to the panel's top-left. */
  items: (Box & { size: number })[]
}

/** "Twitch chat" mock row: the same emote at 112/56/28 px side by side (scaled by `k`). */
export function chatStripLayout(k: number, sizes: readonly number[] = CHAT_SIZES, gap = 28, padding = 22, labelH = 22): ChatStrip {
  const gp = gap * k
  const pd = padding * k
  const tallest = Math.max(...sizes) * k
  let x = pd
  const items = sizes.map((size) => {
    const s = size * k
    const item = { x, y: pd + (tallest - s) / 2, w: s, h: s, size }
    x += s + gp
    return item
  })
  return { width: x - gp + pd, height: tallest + pd * 2 + labelH * k, items }
}

export function moveItem<T>(arr: readonly T[], from: number, to: number): T[] {
  const out = [...arr]
  if (from < 0 || from >= out.length || to < 0 || to >= out.length || from === to) return out
  const [it] = out.splice(from, 1)
  out.splice(to, 0, it as T)
  return out
}

/** Relative luminance 0..1 of a #RRGGBB color. */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 1
  const n = parseInt(m[1] as string, 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * (ch[0] as number) + 0.7152 * (ch[1] as number) + 0.0722 * (ch[2] as number)
}

export const isDarkColor = (hex: string) => luminance(hex) < 0.28

export const MIN_OUTPUT = 256
export const MAX_OUTPUT = 4096

export function clampOutputSize(v: number): number {
  if (!Number.isFinite(v)) return 1080
  return Math.min(MAX_OUTPUT, Math.max(MIN_OUTPUT, Math.round(v)))
}

/** Deterministic PRNG (mulberry32) so the sparkle pattern doesn't flicker between renders. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function safeFileName(s: string, fallback = 'Checkyart'): string {
  const cleaned = s.trim().replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '')
  return cleaned || fallback
}

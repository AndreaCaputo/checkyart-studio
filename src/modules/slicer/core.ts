/**
 * Auto-Slicer core: PURE functions on RGBA buffers (Uint8ClampedArray + width/height)
 * and plain geometry. No DOM, no canvas — safe in workers and fully unit-tested.
 */

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export type RGB = [number, number, number]

export type DetectMode = 'auto' | 'alpha' | 'flattened'

export interface DetectOptions {
  /** auto = per cell: real transparency inside the cell → alpha, otherwise flattened. */
  mode: DetectMode
  /** Alpha mode: pixels with alpha > threshold are drawing. */
  alphaThreshold: number
  /** Flattened mode: max RGB distance (0..441) from a background colour to be flood-filled away. */
  tolerance: number
  /** Connected drawn components smaller than this (px, in the source image) are noise. */
  minComponentSize: number
  /** Background colours for the flood fill (cell colour, board background…). */
  backgroundColors: RGB[]
  /** Fraction of transparent pixels inside the cell above which auto → alpha. */
  transparencyRatio: number
  /**
   * Flattened mode: also treat the median colour of the buffer's outer ring (the board
   * margin around the cell) as background. Used when no template tells us the colours.
   */
  autoBackground?: boolean
}

export const DEFAULT_DETECT: DetectOptions = {
  mode: 'auto',
  alphaThreshold: 8,
  tolerance: 48,
  minComponentSize: 24,
  backgroundColors: [[255, 255, 255]],
  transparencyRatio: 0.01,
}

/* ---------------- colour helpers ---------------- */

export function parseHex(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function colorDistance(a: RGB, b: RGB): number {
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return Math.sqrt(dr * dr + dg * dg + db * db)
}

/** Average colour + mean alpha of a rect of the buffer. */
export function averageColor(data: Uint8ClampedArray, width: number, rect: Rect): { rgb: RGB; alpha: number } {
  let r = 0
  let g = 0
  let b = 0
  let a = 0
  let wsum = 0
  let n = 0
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const i = (y * width + x) * 4
      const al = data[i + 3]
      r += data[i] * al
      g += data[i + 1] * al
      b += data[i + 2] * al
      wsum += al
      a += al
      n++
    }
  }
  if (!n) return { rgb: [0, 0, 0], alpha: 0 }
  const rgb: RGB = wsum ? [Math.round(r / wsum), Math.round(g / wsum), Math.round(b / wsum)] : [0, 0, 0]
  return { rgb, alpha: a / n }
}

/** Median colour along the border of `rect` (opaque pixels only). Null if the border is transparent. */
export function borderMedianColor(data: Uint8ClampedArray, width: number, rect: Rect): RGB | null {
  const rs: number[] = []
  const gs: number[] = []
  const bs: number[] = []
  const push = (x: number, y: number) => {
    const i = (y * width + x) * 4
    if (data[i + 3] < 200) return
    rs.push(data[i])
    gs.push(data[i + 1])
    bs.push(data[i + 2])
  }
  const x1 = rect.x + rect.w - 1
  const y1 = rect.y + rect.h - 1
  for (let x = rect.x; x <= x1; x++) {
    push(x, rect.y)
    push(x, y1)
  }
  for (let y = rect.y + 1; y < y1; y++) {
    push(rect.x, y)
    push(x1, y)
  }
  if (!rs.length) return null
  const med = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1]
  return [med(rs), med(gs), med(bs)]
}

/* ---------------- geometry ---------------- */

export function scaleRect(r: Rect, sx: number, sy = sx): Rect {
  return { x: r.x * sx, y: r.y * sy, w: r.w * sx, h: r.h * sy }
}

/** Integer rect covering `r` (floor origin, ceil far edge). */
export function roundOut(r: Rect): Rect {
  const x = Math.floor(r.x)
  const y = Math.floor(r.y)
  return { x, y, w: Math.ceil(r.x + r.w) - x, h: Math.ceil(r.y + r.h) - y }
}

/** Nearest whole-pixel rect: unlike `roundOut` it never takes a line from outside the cell. */
export function roundNearest(r: Rect): Rect {
  const x = Math.round(r.x)
  const y = Math.round(r.y)
  return { x, y, w: Math.round(r.x + r.w) - x, h: Math.round(r.y + r.h) - y }
}

export function expandRect(r: Rect, pad: number): Rect {
  return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 }
}

export function intersectRect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const x2 = Math.min(a.x + a.w, b.x + b.w)
  const y2 = Math.min(a.y + a.h, b.y + b.h)
  if (x2 <= x || y2 <= y) return null
  return { x, y, w: x2 - x, h: y2 - y }
}

export function unionRect(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}

export function clampRect(r: Rect, w: number, h: number): Rect | null {
  return intersectRect(r, { x: 0, y: 0, w, h })
}

export interface GridSpec {
  rows: number
  cols: number
  /** Outer margins in image px. */
  marginLeft: number
  marginRight: number
  marginTop: number
  marginBottom: number
  /** Gap between cells in image px. */
  gap: number
}

/** Manual grid fallback: cell rects (row-major) filling the image inside margins. */
export function gridRects(imgW: number, imgH: number, g: GridSpec): Rect[] {
  const rows = Math.max(1, Math.floor(g.rows))
  const cols = Math.max(1, Math.floor(g.cols))
  const innerW = imgW - g.marginLeft - g.marginRight - g.gap * (cols - 1)
  const innerH = imgH - g.marginTop - g.marginBottom - g.gap * (rows - 1)
  const cw = Math.max(1, innerW / cols)
  const ch = Math.max(1, innerH / rows)
  const out: Rect[] = []
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      out.push({ x: g.marginLeft + c * (cw + g.gap), y: g.marginTop + r * (ch + g.gap), w: cw, h: ch })
  return out
}

export type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

/** Apply a pointer drag (dx, dy in image px) to a rect via a handle, kept inside bounds. */
export function dragRect(r: Rect, handle: Handle, dx: number, dy: number, bounds: Rect, minSize = 4): Rect {
  let { x, y, w, h } = r
  const bx2 = bounds.x + bounds.w
  const by2 = bounds.y + bounds.h
  if (handle === 'move') {
    x = Math.min(Math.max(bounds.x, x + dx), bx2 - w)
    y = Math.min(Math.max(bounds.y, y + dy), by2 - h)
    return { x, y, w, h }
  }
  let x2 = x + w
  let y2 = y + h
  if (handle.includes('w')) x = Math.min(Math.max(bounds.x, x + dx), x2 - minSize)
  if (handle.includes('e')) x2 = Math.max(Math.min(bx2, x2 + dx), x + minSize)
  if (handle.includes('n')) y = Math.min(Math.max(bounds.y, y + dy), y2 - minSize)
  if (handle.includes('s')) y2 = Math.max(Math.min(by2, y2 + dy), y + minSize)
  return { x, y, w: x2 - x, h: y2 - y }
}

/* ---------------- template recognition ---------------- */

export interface TemplateLike {
  id: string
  settings: { canvasWidth: number; canvasHeight: number; background: string; cellColor: string }
}

export interface TemplateMatch<T extends TemplateLike> {
  template: T
  scale: number
  /** Relative aspect ratio error (0 = identical). */
  aspectError: number
}

/**
 * Templates whose aspect ratio matches the image within `tolerance` (relative, default 0.5%).
 * Uniform scale is allowed (Procreate may export at a different size). Best first.
 */
export function matchByAspect<T extends TemplateLike>(
  imgW: number,
  imgH: number,
  templates: T[],
  tolerance = 0.005,
): TemplateMatch<T>[] {
  const ar = imgW / imgH
  const out: TemplateMatch<T>[] = []
  for (const t of templates) {
    const { canvasWidth: tw, canvasHeight: th } = t.settings
    if (!tw || !th) continue
    const aspectError = Math.abs(ar / (tw / th) - 1)
    if (aspectError <= tolerance) out.push({ template: t, scale: imgW / tw, aspectError })
  }
  return out.sort((a, b) => a.aspectError - b.aspectError || Math.abs(Math.log(a.scale)) - Math.abs(Math.log(b.scale)))
}

/** Corner sample rects (template coords) that should show the board background. */
export function marginSampleRects(tplW: number, tplH: number, margin: number): Rect[] {
  const s = Math.max(2, Math.min(32, Math.floor(margin / 2)))
  const o = Math.max(1, Math.floor(s / 4))
  return [
    { x: o, y: o, w: s, h: s },
    { x: tplW - o - s, y: o, w: s, h: s },
    { x: o, y: tplH - o - s, w: s, h: s },
    { x: tplW - o - s, y: tplH - o - s, w: s, h: s },
  ]
}

export type BackgroundVerdict = 'match' | 'transparent' | 'mismatch'

/**
 * Confirm a template by the margin colour. Transparent margins (template layer hidden)
 * cannot confirm nor reject: 'transparent'.
 */
export function verifyBackground(samples: { rgb: RGB; alpha: number }[], background: RGB, tolerance = 40): BackgroundVerdict {
  const opaque = samples.filter((s) => s.alpha > 200)
  if (opaque.length === 0) return 'transparent'
  const ok = opaque.filter((s) => colorDistance(s.rgb, background) <= tolerance).length
  return ok * 2 >= opaque.length ? 'match' : 'mismatch'
}

/* ---------------- detection ---------------- */

export function transparentFraction(data: Uint8ClampedArray, width: number, rect: Rect, threshold = 250): number {
  let n = 0
  let t = 0
  for (let y = rect.y; y < rect.y + rect.h; y++)
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      n++
      if (data[(y * width + x) * 4 + 3] < threshold) t++
    }
  return n ? t / n : 0
}

/** Alpha mode: mask = 255 where alpha > threshold. */
export function alphaMask(data: Uint8ClampedArray, width: number, height: number, threshold: number): Uint8ClampedArray {
  const mask = new Uint8ClampedArray(width * height)
  for (let p = 0, i = 3; p < mask.length; p++, i += 4) if (data[i] > threshold) mask[p] = 255
  return mask
}

function minDistance(data: Uint8ClampedArray, i: number, colors: RGB[]): number {
  let best = Infinity
  for (const c of colors) {
    const dr = data[i] - c[0]
    const dg = data[i + 1] - c[1]
    const db = data[i + 2] - c[2]
    const d = dr * dr + dg * dg + db * db
    if (d < best) best = d
  }
  return Math.sqrt(best)
}

/**
 * Flattened mode: flood fill from the buffer border over pixels close to a background
 * colour (or transparent). Drawn = NOT reached, so near-white areas enclosed by an
 * outline are kept. Returns the mask (255 drawn, 0 background) and a soft 1px edge:
 * drawn pixels touching the filled background get a partial alpha by colour distance.
 */
export function floodMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  colors: RGB[],
  tolerance: number,
  alphaThreshold = 8,
): Uint8ClampedArray {
  const n = width * height
  const bgLike = new Uint8Array(n)
  for (let p = 0, i = 0; p < n; p++, i += 4)
    if (data[i + 3] <= alphaThreshold || minDistance(data, i, colors) <= tolerance) bgLike[p] = 1

  const reached = new Uint8Array(n)
  const stack = new Int32Array(n)
  let sp = 0
  const seed = (p: number) => {
    if (bgLike[p] && !reached[p]) {
      reached[p] = 1
      stack[sp++] = p
    }
  }
  for (let x = 0; x < width; x++) {
    seed(x)
    seed((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    seed(y * width)
    seed(y * width + width - 1)
  }
  while (sp > 0) {
    const p = stack[--sp]
    const x = p % width
    if (x > 0) seed(p - 1)
    if (x < width - 1) seed(p + 1)
    if (p >= width) seed(p - width)
    if (p < n - width) seed(p + width)
  }

  const mask = new Uint8ClampedArray(n)
  const soft = Math.max(1, tolerance * 3)
  for (let p = 0; p < n; p++) {
    if (reached[p]) continue
    const x = p % width
    const edge =
      (x > 0 && reached[p - 1]) ||
      (x < width - 1 && reached[p + 1]) ||
      (p >= width && reached[p - width]) ||
      (p < n - width && reached[p + width])
    if (!edge) {
      mask[p] = 255
      continue
    }
    const d = minDistance(data, p * 4, colors)
    mask[p] = Math.max(64, Math.min(255, Math.round((255 * (d - tolerance)) / soft) + 64))
  }
  return mask
}

export interface Components {
  labels: Int32Array // 0 = none, 1..count
  count: number
  sizes: number[] // index = label
  boxes: Rect[] // index = label
}

/** 8-connected components of mask > threshold. */
export function connectedComponents(mask: Uint8ClampedArray, width: number, height: number, threshold = 0): Components {
  const n = width * height
  const labels = new Int32Array(n)
  const stack = new Int32Array(n)
  const sizes: number[] = [0]
  const boxes: Rect[] = [{ x: 0, y: 0, w: 0, h: 0 }]
  let count = 0
  for (let s = 0; s < n; s++) {
    if (labels[s] || mask[s] <= threshold) continue
    count++
    labels[s] = count
    let sp = 0
    stack[sp++] = s
    let size = 0
    let x0 = width
    let y0 = height
    let x1 = -1
    let y1 = -1
    while (sp > 0) {
      const p = stack[--sp]
      const px = p % width
      const py = (p - px) / width
      size++
      if (px < x0) x0 = px
      if (px > x1) x1 = px
      if (py < y0) y0 = py
      if (py > y1) y1 = py
      for (let dy = -1; dy <= 1; dy++) {
        const ny = py + dy
        if (ny < 0 || ny >= height) continue
        for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx
          if (nx < 0 || nx >= width || (dx === 0 && dy === 0)) continue
          const q = ny * width + nx
          if (!labels[q] && mask[q] > threshold) {
            labels[q] = count
            stack[sp++] = q
          }
        }
      }
    }
    sizes.push(size)
    boxes.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 })
  }
  return { labels, count, sizes, boxes }
}

/**
 * Remove noise specks (< minSize px) and components that do not touch `keepRect`
 * (e.g. label text or the neighbour's strokes caught by the outward padding).
 * Mutates and returns `mask`, plus how many components were dropped.
 */
export function cleanMask(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
  minSize: number,
  keepRect?: Rect,
): { mask: Uint8ClampedArray; removed: number } {
  const cc = connectedComponents(mask, width, height)
  const drop = new Uint8Array(cc.count + 1)
  let removed = 0
  for (let l = 1; l <= cc.count; l++) {
    const tooSmall = cc.sizes[l] < minSize
    const outside = keepRect ? !intersectRect(cc.boxes[l], keepRect) || !componentTouches(cc, l, width, keepRect) : false
    if (tooSmall || outside) {
      drop[l] = 1
      removed++
    }
  }
  if (removed) for (let p = 0; p < mask.length; p++) if (drop[cc.labels[p]]) mask[p] = 0
  return { mask, removed }
}

function componentTouches(cc: Components, label: number, width: number, r: Rect): boolean {
  const b = intersectRect(cc.boxes[label], r)
  if (!b) return false
  for (let y = b.y; y < b.y + b.h; y++)
    for (let x = b.x; x < b.x + b.w; x++) if (cc.labels[y * width + x] === label) return true
  return false
}

/** Bounding box of mask > threshold, or null when empty. */
export function maskBBox(mask: Uint8ClampedArray, width: number, height: number, threshold = 0): Rect | null {
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      if (mask[row + x] > threshold) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

/**
 * Multiply the buffer alpha by the mask (in place). Partial-alpha edge pixels are
 * "un-blended" from the nearest background colour to limit light halos.
 */
export function applyMask(data: Uint8ClampedArray, mask: Uint8ClampedArray, colors: RGB[] = []): Uint8ClampedArray {
  for (let p = 0, i = 0; p < mask.length; p++, i += 4) {
    const m = mask[p]
    if (m === 255) continue
    if (m === 0) {
      data[i + 3] = 0
      continue
    }
    if (colors.length) {
      let best = colors[0]
      let bd = Infinity
      for (const c of colors) {
        const d = (data[i] - c[0]) ** 2 + (data[i + 1] - c[1]) ** 2 + (data[i + 2] - c[2]) ** 2
        if (d < bd) {
          bd = d
          best = c
        }
      }
      const a = m / 255
      for (let k = 0; k < 3; k++) data[i + k] = (data[i + k] - (1 - a) * best[k]) / a
    }
    data[i + 3] = Math.round((data[i + 3] * m) / 255)
  }
  return data
}

export interface CellDetection {
  mode: 'alpha' | 'flattened'
  /** Background colours actually used (flattened), for edge un-blending. */
  colors: RGB[]
  mask: Uint8ClampedArray
  /** Drawn bbox in buffer coords, null if the cell is empty. */
  bbox: Rect | null
  empty: boolean
  removedComponents: number
}

/**
 * Detect the drawing of ONE cell. `data` is the cell rect plus outward padding;
 * `cell` is the cell rect in buffer coords. Strokes may cross the cell edge into the
 * padding: they are kept as long as their component touches the cell.
 */
export function detectCell(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cell: Rect,
  opts: DetectOptions = DEFAULT_DETECT,
): CellDetection {
  const inner = clampRect(roundOut(cell), width, height) ?? { x: 0, y: 0, w: width, h: height }
  let mode: 'alpha' | 'flattened'
  if (opts.mode === 'auto') mode = transparentFraction(data, width, inner) > opts.transparencyRatio ? 'alpha' : 'flattened'
  else mode = opts.mode
  const colors = [...opts.backgroundColors]
  if (mode === 'flattened' && opts.autoBackground) {
    const ring = borderMedianColor(data, width, { x: 0, y: 0, w: width, h: height })
    if (ring && !colors.some((c) => colorDistance(c, ring) <= opts.tolerance / 2)) colors.push(ring)
  }
  const mask =
    mode === 'alpha'
      ? alphaMask(data, width, height, opts.alphaThreshold)
      : floodMask(data, width, height, colors, opts.tolerance, opts.alphaThreshold)
  const { removed } = cleanMask(mask, width, height, opts.minComponentSize, inner)
  const bbox = maskBBox(mask, width, height)
  return { mode, colors, mask, bbox, empty: !bbox, removedComponents: removed }
}

/* ---------------- native crop (illustrations, Twitch assets) ---------------- */

/**
 * Box of the pixels that are not fully transparent, null when there are none. Colours are
 * never looked at, so a white border stays. Pixels are read in bands to limit memory.
 */
export function trimTransparent(
  width: number,
  height: number,
  readBand: (y: number, h: number) => Uint8ClampedArray,
  bandHeight = 512,
): Rect | null {
  let box: Rect | null = null
  for (let y = 0; y < height; y += bandHeight) {
    const h = Math.min(bandHeight, height - y)
    const b = maskBBox(alphaMask(readBand(y, h), width, h, 0), width, h)
    if (!b) continue
    const r = { ...b, y: b.y + y }
    box = box ? unionRect(box, r) : r
  }
  return box
}

/** iPadOS Safari refuses canvases over 4096×4096 px of area. */
export const NATIVE_MAX_PIXELS = 4096 * 4096
export const NATIVE_MAX_SIDE = 8192

/** Output size of a native crop: its own size, reduced only past the canvas limits. */
export function nativeSize(w: number, h: number): { w: number; h: number; reduced: boolean } {
  const k = Math.min(1, Math.sqrt(NATIVE_MAX_PIXELS / (w * h)), NATIVE_MAX_SIDE / Math.max(w, h))
  if (k === 1) return { w, h, reduced: false }
  return { w: Math.max(1, Math.floor(w * k)), h: Math.max(1, Math.floor(h * k)), reduced: true }
}

/* ---------------- centering ---------------- */

export interface PlacementOptions {
  masterSize: number
  /** Safety margin on every side, % of masterSize. */
  marginPct: number
  /** Extra user zoom (1 = fit). Clamped so the drawing never leaves the canvas. */
  zoom?: number
  /** Manual centering offset in master px. Clamped so nothing is cropped. */
  offsetX?: number
  offsetY?: number
}

export interface Placement {
  scale: number
  dx: number
  dy: number
  dw: number
  dh: number
}

/**
 * Fit a bbox (w×h) centered into a square master with a safety margin, without
 * distortion. Never crops: zoom and offsets are clamped to keep it inside.
 */
export function computePlacement(bw: number, bh: number, o: PlacementOptions): Placement {
  const M = o.masterSize
  const margin = (Math.min(Math.max(o.marginPct, 0), 45) / 100) * M
  const safe = Math.max(1, M - margin * 2)
  const fit = Math.min(safe / bw, safe / bh)
  const maxScale = Math.min(M / bw, M / bh)
  const scale = Math.min(fit * Math.max(0.05, o.zoom ?? 1), maxScale)
  const dw = bw * scale
  const dh = bh * scale
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
  const dx = clamp((M - dw) / 2 + (o.offsetX ?? 0), 0, Math.max(0, M - dw))
  const dy = clamp((M - dh) / 2 + (o.offsetY ?? 0), 0, Math.max(0, M - dh))
  return { scale, dx, dy, dw, dh }
}

/* ---------------- naming ---------------- */

export function sanitizeName(s: string): string {
  return (
    s
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'slice'
  )
}

export function sliceFileName(code: string, name: string): string {
  return `${sanitizeName(code)}_${sanitizeName(name)}.png`
}

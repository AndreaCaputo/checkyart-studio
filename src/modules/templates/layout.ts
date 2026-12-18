/**
 * Pure grid layout for Procreate template boards (no DOM, no React).
 *
 * LAYOUT RULE (over-constrained sizes):
 *  - fitMode 'content' (default): the cell size is authoritative. The canvas is DERIVED:
 *      width  = 2·margin + cols·cell + (cols−1)·gap
 *      height = 2·margin + header + [gap] + rows·(label + cell) + (rows−1)·gap + [gap] + footer
 *    (the [gap] separators exist only when header/footer height > 0).
 *    `canvasWidth/canvasHeight` in the input are used only as an orientation hint for the auto grid.
 *  - fitMode 'canvas': the canvas size is authoritative. The cell size is the LARGEST integer
 *    uniform size that fits inside the canvas minus margins/header/footer/labels/gaps; the leftover
 *    pixels are split evenly so the outer margins stay symmetric (grid centered).
 *
 * Header is pinned at (margin, margin), footer at (margin, H − margin − footer), both full inner width.
 * Every label sits in `labelRect`, directly ABOVE its cell, never inside the cell rect.
 * Exactly n cells for n inputs; rows are balanced (lengths differ by ≤ 1, longer rows first,
 * shorter rows centered). All coordinates are integers.
 */
import type { Rect, TemplateCell, TemplateSettings, UUID } from '@/db/types'
import { canvasFits } from '@/lib/image'

export type FitMode = 'content' | 'canvas'
export type GridMode = 'auto' | 'manual'

/** TemplateSettings + generator-only options (stored structurally in presets/templates). */
export interface GeneratorSettings extends TemplateSettings {
  fitMode: FitMode
  gridMode: GridMode
}

export interface CellInput {
  itemId?: UUID
  code: string
  name: string
  baseImageFileId?: UUID
}

export interface TemplateLayout {
  canvasWidth: number
  canvasHeight: number
  cellSize: number
  rows: number
  columns: number
  rowLengths: number[]
  cells: TemplateCell[]
  header: Rect
  footer: Rect
  /** Blocking problems: export must be disabled when non-empty. */
  errors: string[]
  /** Canvas within the iPad cap (`canvasFits`). */
  fits: boolean
}

export const LAVENDER = '#D8D4FA'

export const DEFAULT_SETTINGS: GeneratorSettings = {
  canvasWidth: 4096,
  canvasHeight: 3072,
  columns: 4,
  rows: 2,
  cellSize: 1000,
  margin: 120,
  gap: 100,
  labelHeight: 110,
  headerHeight: 300,
  footerHeight: 110,
  background: LAVENDER,
  cellColor: '#FFFFFF',
  basePoseOpacity: 0.35,
  assetType: 'Custom Emotes',
  fitMode: 'content',
  gridMode: 'auto',
}

/** Fill missing/invalid fields (old presets, partial data) with defaults. */
export function normalizeSettings(raw: Partial<GeneratorSettings> | undefined | null): GeneratorSettings {
  const s = { ...DEFAULT_SETTINGS, ...(raw ?? {}) }
  const int = (v: unknown, d: number, min = 0) => {
    const n = Math.round(Number(v))
    return Number.isFinite(n) && n >= min ? n : d
  }
  return {
    ...s,
    canvasWidth: int(s.canvasWidth, DEFAULT_SETTINGS.canvasWidth, 1),
    canvasHeight: int(s.canvasHeight, DEFAULT_SETTINGS.canvasHeight, 1),
    columns: int(s.columns, DEFAULT_SETTINGS.columns, 1),
    rows: int(s.rows, DEFAULT_SETTINGS.rows, 1),
    cellSize: int(s.cellSize, DEFAULT_SETTINGS.cellSize, 1),
    margin: int(s.margin, DEFAULT_SETTINGS.margin),
    gap: int(s.gap, DEFAULT_SETTINGS.gap),
    labelHeight: int(s.labelHeight, DEFAULT_SETTINGS.labelHeight),
    headerHeight: int(s.headerHeight, DEFAULT_SETTINGS.headerHeight),
    footerHeight: int(s.footerHeight, DEFAULT_SETTINGS.footerHeight),
    basePoseOpacity: Math.min(1, Math.max(0, Number(s.basePoseOpacity) || 0)),
    fitMode: s.fitMode === 'canvas' ? 'canvas' : 'content',
    gridMode: s.gridMode === 'manual' ? 'manual' : 'auto',
  }
}

/** Balanced row lengths: n items over `rows` rows, longer rows first. */
export function balancedRows(n: number, rows: number): number[] {
  if (n <= 0 || rows <= 0) return []
  const base = Math.floor(n / rows)
  const extra = n % rows
  return Array.from({ length: rows }, (_, i) => base + (i < extra ? 1 : 0))
}

/** Validate a manual grid for n items. Returns an error message or null. */
export function validateGrid(n: number, rows: number, columns: number): string | null {
  if (!Number.isInteger(rows) || !Number.isInteger(columns) || rows < 1 || columns < 1)
    return 'Righe e colonne devono essere numeri interi ≥ 1.'
  if (rows > n) return `Troppe righe: con ${n} asset resterebbero righe vuote (max ${n}).`
  if (rows * columns < n) return `La griglia ${columns}×${rows} contiene solo ${rows * columns} celle: servono ${n}.`
  if (Math.ceil(n / rows) < columns)
    return `Con ${rows} righe bastano ${Math.ceil(n / rows)} colonne: ${columns} lascerebbe colonne vuote.`
  return null
}

interface Chrome {
  sepTop: number
  sepBottom: number
}
function chrome(s: TemplateSettings): Chrome {
  return { sepTop: s.headerHeight > 0 ? s.gap : 0, sepBottom: s.footerHeight > 0 ? s.gap : 0 }
}

function gridDims(rows: number, cols: number, cell: number, s: TemplateSettings) {
  return {
    w: cols * cell + (cols - 1) * s.gap,
    h: rows * (s.labelHeight + cell) + (rows - 1) * s.gap,
  }
}

/** Largest integer cell size fitting the canvas for a rows×cols grid (fit-to-canvas). */
export function fitCellSize(s: TemplateSettings, rows: number, cols: number): number {
  const c = chrome(s)
  const availW = s.canvasWidth - 2 * s.margin - (cols - 1) * s.gap
  const availH =
    s.canvasHeight - 2 * s.margin - s.headerHeight - s.footerHeight - c.sepTop - c.sepBottom - (rows - 1) * s.gap - rows * s.labelHeight
  return Math.max(0, Math.floor(Math.min(availW / cols, availH / rows)))
}

/** Candidate grids for n items: one per distinct row count, with effective columns = ceil(n/rows). */
function candidates(n: number): { rows: number; cols: number }[] {
  const out: { rows: number; cols: number }[] = []
  const seen = new Set<number>()
  for (let r = 1; r <= n; r++) {
    const c = Math.ceil(n / r)
    const rr = Math.ceil(n / c) // smallest row count for this column count
    if (seen.has(c) || rr !== r) continue
    seen.add(c)
    out.push({ rows: r, cols: c })
  }
  return out
}

/** Auto grid choice. Content mode: cell-grid aspect closest to the canvas orientation hint. Canvas mode: biggest cell. */
export function chooseGrid(n: number, s: GeneratorSettings): { rows: number; cols: number } {
  if (n <= 1) return { rows: 1, cols: 1 }
  const target = s.canvasWidth / s.canvasHeight
  let best = { rows: 1, cols: n }
  let bestScore = Infinity
  for (const g of candidates(n)) {
    const empty = g.rows * g.cols - n
    let score: number
    if (s.fitMode === 'canvas') {
      score = -fitCellSize(s, g.rows, g.cols) + empty * 1e-3
    } else {
      // Aspect of the cell grid itself (labels included, header/footer excluded so a tall header
      // doesn't push small counts into a single strip).
      const d = gridDims(g.rows, g.cols, s.cellSize, s)
      score = Math.abs(Math.log(d.w / d.h / target)) + empty * 0.01
    }
    if (score < bestScore - 1e-9) {
      bestScore = score
      best = g
    }
  }
  return best
}

export function layoutTemplate(input: GeneratorSettings, cellsInput: CellInput[]): TemplateLayout {
  const s = normalizeSettings(input)
  const n = cellsInput.length
  const errors: string[] = []
  const empty = (): TemplateLayout => ({
    canvasWidth: 0,
    canvasHeight: 0,
    cellSize: 0,
    rows: 0,
    columns: 0,
    rowLengths: [],
    cells: [],
    header: { x: 0, y: 0, w: 0, h: 0 },
    footer: { x: 0, y: 0, w: 0, h: 0 },
    errors,
    fits: false,
  })
  if (n === 0) {
    errors.push('Aggiungi almeno un asset.')
    return empty()
  }

  let rows: number
  let cols: number
  if (s.gridMode === 'manual') {
    const err = validateGrid(n, s.rows, s.columns)
    if (err) {
      errors.push(err)
      return empty()
    }
    rows = s.rows
    cols = s.columns
  } else {
    ;({ rows, cols } = chooseGrid(n, s))
  }
  const rowLengths = balancedRows(n, rows)
  cols = Math.max(...rowLengths) // no phantom column

  const c = chrome(s)
  let cell: number
  let W: number
  let H: number
  if (s.fitMode === 'canvas') {
    cell = fitCellSize(s, rows, cols)
    if (cell < 1) {
      errors.push('Il canvas è troppo piccolo per questa griglia con margini, etichette e header/footer attuali.')
      return empty()
    }
    W = s.canvasWidth
    H = s.canvasHeight
  } else {
    cell = s.cellSize
    const d = gridDims(rows, cols, cell, s)
    W = d.w + 2 * s.margin
    H = d.h + 2 * s.margin + s.headerHeight + s.footerHeight + c.sepTop + c.sepBottom
  }

  const grid = gridDims(rows, cols, cell, s)
  const innerW = W - 2 * s.margin
  const contentTop = s.margin + s.headerHeight + c.sepTop
  const contentBottom = H - s.margin - s.footerHeight - c.sepBottom
  const gridX = s.margin + Math.floor((innerW - grid.w) / 2)
  const gridY = contentTop + Math.floor((contentBottom - contentTop - grid.h) / 2)
  const step = cell + s.gap
  const rowStep = s.labelHeight + cell + s.gap

  const cells: TemplateCell[] = []
  let k = 0
  rowLengths.forEach((len, r) => {
    const offset = Math.round(((cols - len) * step) / 2)
    for (let i = 0; i < len; i++, k++) {
      const src = cellsInput[k]
      const x = gridX + offset + i * step
      const labelY = gridY + r * rowStep
      cells.push({
        index: k,
        ...(src.itemId ? { itemId: src.itemId } : {}),
        code: src.code,
        name: src.name,
        labelRect: { x, y: labelY, w: cell, h: s.labelHeight },
        rect: { x, y: labelY + s.labelHeight, w: cell, h: cell },
        ...(src.baseImageFileId ? { baseImageFileId: src.baseImageFileId } : {}),
      })
    }
  })

  const fits = canvasFits(W, H)
  if (!fits)
    errors.push(
      `Canvas ${W}×${H} px (${((W * H) / 1e6).toFixed(1)} MP) supera il limite di iPad/Procreate: riduci la dimensione delle celle o usa "Adatta al limite iPad".`,
    )

  return {
    canvasWidth: W,
    canvasHeight: H,
    cellSize: cell,
    rows,
    columns: cols,
    rowLengths,
    cells,
    header: { x: s.margin, y: s.margin, w: innerW, h: s.headerHeight },
    footer: { x: s.margin, y: H - s.margin - s.footerHeight, w: innerW, h: s.footerHeight },
    errors,
    fits,
  }
}

/** Header/footer rects from saved (effective) settings — same convention as layoutTemplate. */
export function chromeRects(s: TemplateSettings): { header: Rect; footer: Rect } {
  const innerW = s.canvasWidth - 2 * s.margin
  return {
    header: { x: s.margin, y: s.margin, w: innerW, h: s.headerHeight },
    footer: { x: s.margin, y: s.canvasHeight - s.margin - s.footerHeight, w: innerW, h: s.footerHeight },
  }
}

/**
 * Largest cell size (≤ current) such that the fit-to-content canvas stays within the iPad cap.
 * Returns null when even a 1px cell doesn't fit (margins/header too big) or the layout is invalid.
 */
export function maxCellSizeForCap(input: GeneratorSettings, cellsInput: CellInput[]): number | null {
  const s = { ...normalizeSettings(input), fitMode: 'content' as const }
  const ok = (size: number) => {
    const l = layoutTemplate({ ...s, cellSize: size }, cellsInput)
    return l.cells.length > 0 && l.fits
  }
  if (!ok(1)) return null
  let lo = 1
  let hi = Math.max(1, s.cellSize)
  if (ok(hi)) return hi
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (ok(mid)) lo = mid
    else hi = mid
  }
  return lo
}

/** Effective settings to persist with a template: canvas = exact PNG size, real rows/cols/cell. */
export function effectiveSettings(s: GeneratorSettings, l: TemplateLayout): GeneratorSettings {
  return {
    ...normalizeSettings(s),
    canvasWidth: l.canvasWidth,
    canvasHeight: l.canvasHeight,
    rows: l.rows,
    columns: l.columns,
    cellSize: l.cellSize,
  }
}

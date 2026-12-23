/** Pure helpers that turn templates/orders into slicer cells and slice-set items. */
import { assetTypeFromText, isNativeType, type AssetType, type Order, type OrderItem, type SliceItem, type Template, type UUID } from '@/db/types'
import { DEFAULT_DETECT, parseHex, scaleRect, type DetectMode, type DetectOptions, type GridSpec, type RGB, type Rect } from './core'
import type { CellResult } from './pipeline'

export interface CellState {
  index: number
  code: string
  name: string
  itemId?: UUID
  tier?: string
  /** Client's choices printed on the template. */
  note?: string
  /** Cell rect in uploaded-image px. */
  rect: Rect
  /** Manual crop override in image px. */
  crop?: Rect
  zoom: number
  offsetX: number
  offsetY: number
  include: boolean
  status: 'idle' | 'processing' | 'done' | 'error'
  result?: CellResult
  error?: string
}

export interface SlicerSettings {
  mode: DetectMode
  alphaThreshold: number
  tolerance: number
  minComponentSize: number
  padding: number
  masterSize: number
  marginPct: number
}

export const DEFAULT_SETTINGS: SlicerSettings = {
  mode: 'auto',
  alphaThreshold: DEFAULT_DETECT.alphaThreshold,
  tolerance: DEFAULT_DETECT.tolerance,
  minComponentSize: DEFAULT_DETECT.minComponentSize,
  padding: 24,
  masterSize: 448,
  marginPct: 4,
}

const blankCell = (index: number, rect: Rect): CellState => ({
  index,
  code: `C${String(index + 1).padStart(2, '0')}`,
  name: `cell-${index + 1}`,
  rect,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  include: true,
  status: 'idle',
})

/** Template cells scaled to the uploaded image size (Procreate may export at another size). */
export function cellsFromTemplate(t: Template, imgW: number, imgH: number, order?: Order): CellState[] {
  const sx = imgW / t.settings.canvasWidth
  const sy = imgH / t.settings.canvasHeight
  return [...t.cells]
    .sort((a, b) => a.index - b.index)
    .map((c) => {
      const item = c.itemId ? order?.items.find((i) => i.id === c.itemId) : undefined
      return {
        ...blankCell(c.index, scaleRect(c.rect, sx, sy)),
        code: c.code || item?.code || `C${c.index + 1}`,
        name: c.name || item?.name || `cell-${c.index + 1}`,
        itemId: c.itemId,
        tier: item?.tier,
        ...(c.note ? { note: c.note } : {}),
      }
    })
}

/** Every line is an illustration / Twitch asset: the upload is a finished image, not a board. */
export const isNativeOrder = (order?: Order) => !!order?.items.length && order.items.every((i) => isNativeType(i.assetType))
const hasNativeLines = (order?: Order) => !!order?.items.some((i) => isNativeType(i.assetType))

/** Lines a manual cell can be linked to by hand (none when the only line is linked by itself). */
export const linkableLines = (order?: Order): OrderItem[] => (order && order.items.length > 1 && hasNativeLines(order) ? order.items : [])

/** Cell fields taken from an order line. */
export const linkToLine = (line: OrderItem): Pick<CellState, 'itemId' | 'code' | 'name' | 'tier'> => ({
  itemId: line.id,
  code: line.code,
  name: line.name || line.code,
  tier: line.tier,
})

/** Manual grid cells, preserving codes/names typed on previous cells with the same index. */
export function cellsFromGrid(rects: Rect[], prev: CellState[] = [], order?: Order): CellState[] {
  const only = rects.length === 1 && isNativeOrder(order) && order?.items.length === 1 ? order.items[0] : undefined
  return rects.map((r, i) => {
    const p = prev.find((c) => c.index === i)
    const line = only ?? (p?.itemId && hasNativeLines(order) ? order?.items.find((x) => x.id === p.itemId) : undefined)
    if (line) {
      const kept = p?.itemId === line.id ? { code: p.code, name: p.name, include: p.include, note: p.note } : {}
      return { ...blankCell(i, r), ...linkToLine(line), ...kept }
    }
    return p ? { ...blankCell(i, r), code: p.code, name: p.name, include: p.include, ...(p.note ? { note: p.note } : {}) } : blankCell(i, r)
  })
}

/** Relative difference between the proportions of an image and of a template's canvas (0 = same). */
export const canvasMismatch = (img: { width: number; height: number }, t: Template) =>
  Math.abs(img.width / img.height / (t.settings.canvasWidth / t.settings.canvasHeight) - 1)

/** `whole`: one cell as large as the image. */
export function defaultGrid(imgW: number, imgH: number, whole = false): GridSpec {
  if (whole) return { rows: 1, cols: 1, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0, gap: 0 }
  const m = Math.round(Math.min(imgW, imgH) * 0.04)
  return { rows: 2, cols: 3, marginLeft: m, marginRight: m, marginTop: m, marginBottom: m, gap: m }
}

/** Type of the cells not linked to a line: the one shared by the whole order, else the template text. */
export function resolveAssetType(template?: Template, order?: Order): AssetType {
  const first = order?.items[0]?.assetType
  if (first && order.items.every((i) => i.assetType === first)) return first
  if (isNativeOrder(order)) return 'other'
  return template ? assetTypeFromText(template.settings.assetType) : 'emote'
}

export function backgroundColorsFor(template?: Template): RGB[] {
  const out: RGB[] = []
  const add = (hex?: string) => {
    const c = hex ? parseHex(hex) : null
    if (c && !out.some((o) => o[0] === c[0] && o[1] === c[1] && o[2] === c[2])) out.push(c)
  }
  add(template?.settings.cellColor ?? '#FFFFFF')
  add(template?.settings.background)
  if (!out.length) out.push([255, 255, 255])
  return out
}

export function detectOptions(s: SlicerSettings, template?: Template): DetectOptions {
  return {
    ...DEFAULT_DETECT,
    mode: s.mode,
    alphaThreshold: s.alphaThreshold,
    tolerance: s.tolerance,
    minComponentSize: s.minComponentSize,
    backgroundColors: backgroundColorsFor(template),
    autoBackground: !template,
  }
}

/** Per-cell type: the order line's own type when known (a cart can mix emotes and badges). */
export function cellAssetType(itemId: UUID | undefined, template?: Template, order?: Order): AssetType {
  const line = itemId ? order?.items.find((i) => i.id === itemId) : undefined
  return line ? line.assetType : resolveAssetType(template, order)
}

/** Cells that will be exported: included, processed and not empty. */
export function exportableCells(cells: CellState[]): CellState[] {
  return cells.filter((c) => c.include && c.result && !c.result.empty && c.result.blob)
}

export function sliceItem(c: CellState, fileId: UUID, assetType: AssetType): SliceItem {
  return {
    cellIndex: c.index,
    code: c.code,
    name: c.name,
    ...(c.itemId ? { itemId: c.itemId } : {}),
    assetType,
    fileId,
    ...(c.tier ? { tier: c.tier } : {}),
  }
}

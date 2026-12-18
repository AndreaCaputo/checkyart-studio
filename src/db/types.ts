/**
 * Data model for Checkyart Studio.
 * Every entity: UUID `id` (sync-safe), human `code`, `schemaVersion`, ISO timestamps.
 * Binaries live only in `files` and are referenced by id.
 */

export const SCHEMA_VERSION = 1

export type ISODate = string
export type UUID = string

export interface BaseRecord {
  id: UUID
  schemaVersion: number
  createdAt: ISODate
  updatedAt: ISODate
}

/* ---------------- Clients ---------------- */

export interface Client extends BaseRecord {
  code: string // CLT-001
  username: string
  displayName: string
  platform: string // VGen, Twitch, Discord, ...
  email?: string
  discord?: string
  notes: string
  archived: boolean
}

/* ---------------- Catalog ---------------- */

export type Category = 'ych' | 'custom' | 'badge'

export const CATEGORY_LABEL: Record<Category, string> = {
  ych: 'YCH Emotes',
  custom: 'Custom Emotes',
  badge: 'Badges',
}

export type CatalogStatus = 'active' | 'archived'

export interface CatalogItem extends BaseRecord {
  code: string // YSU001
  category: Category
  name: string
  description: string
  price?: number
  tags: string[]
  status: CatalogStatus
  imageFileId?: UUID
}

/** A sellable service, e.g. "YCH — Summer Emotes", grouping catalog items. */
export interface Service extends BaseRecord {
  code: string // SRV-001
  category: Category
  name: string
  description: string
  price?: number // indicative price per asset
  catalogItemIds: UUID[]
  coverFileId?: UUID
  status: CatalogStatus
}

/* ---------------- Orders / Commissions ---------------- */

export type OrderStatus =
  | 'draft'
  | 'pending'
  | 'in_progress'
  | 'ready_for_review'
  | 'completed'
  | 'delivered'
  | 'archived'

export const ORDER_STATUSES: OrderStatus[] = [
  'draft',
  'pending',
  'in_progress',
  'ready_for_review',
  'completed',
  'delivered',
  'archived',
]

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  draft: 'Draft',
  pending: 'Pending',
  in_progress: 'In Progress',
  ready_for_review: 'Ready for Review',
  completed: 'Completed',
  delivered: 'Delivered',
  archived: 'Archived',
}

/** Dashboard groupings. */
export const ACTIVE_STATUSES: OrderStatus[] = ['in_progress', 'ready_for_review']
export const PENDING_STATUSES: OrderStatus[] = ['draft', 'pending']
export const COMPLETED_STATUSES: OrderStatus[] = ['completed', 'delivered']

export type Platform = 'twitch' | 'discord' | 'youtube'
export const PLATFORMS: Platform[] = ['twitch', 'discord', 'youtube']
export const PLATFORM_LABEL: Record<Platform, string> = {
  twitch: 'Twitch',
  discord: 'Discord',
  youtube: 'YouTube',
}

/** One requested asset inside an order (YCH design, custom expression, or badge tier). */
export interface OrderItem {
  id: UUID
  /** Catalog item for YCH/badges; absent for free-form custom expressions. */
  catalogItemId?: UUID
  code: string // asset code shown on template cells, e.g. YSU001 or E01
  name: string // expression / design name, e.g. "Eating"
  notes: string
  /** Badges: tier label (e.g. "1 month") and variant. */
  tier?: string
  variant?: string
}

export interface PaletteColor {
  id: UUID
  hex: string // #RRGGBB
  name: string
  notes: string
}

export interface Order extends BaseRecord {
  code: string // ORD-0001
  clientId: UUID
  status: OrderStatus
  category: Category
  serviceId?: UUID
  items: OrderItem[]
  platforms: Platform[]
  palette: PaletteColor[]
  referenceFileIds: UUID[]
  notes: string
  templateIds: UUID[]
  generatedFileIds: UUID[]
  totalPrice?: number
  statusHistory: { status: OrderStatus; at: ISODate }[]
}

/* ---------------- Templates (Procreate boards) ---------------- */

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface TemplateCell {
  index: number
  itemId?: UUID // OrderItem id, when generated from an order
  code: string
  name: string
  rect: Rect // drawable white cell, canvas px
  labelRect: Rect // label area ABOVE the cell (never inside the crop)
  baseImageFileId?: UUID // YCH base pose shown inside the cell
}

export interface TemplateSettings {
  canvasWidth: number
  canvasHeight: number
  columns: number
  rows: number
  cellSize: number
  margin: number
  gap: number
  labelHeight: number
  headerHeight: number
  footerHeight: number
  background: string
  cellColor: string
  basePoseOpacity: number
  assetType: string // e.g. "Custom Emotes"
}

/** Persisted template: everything the Smart Slicer needs to cut reliably. */
export interface Template extends BaseRecord {
  code: string // TPL-0001
  name: string
  orderId?: UUID
  clientName: string
  platforms: Platform[]
  settings: TemplateSettings
  cells: TemplateCell[]
  pngFileId?: UUID
}

/* ---------------- Presets / settings ---------------- */

export type PresetKind = 'template' | 'export'

export interface ExportSize {
  label: string // "112"
  width: number
  height: number
}

export interface ExportFormatPreset {
  platform: Platform
  assetType: 'emote' | 'badge' | 'other'
  sizes: ExportSize[]
  maxFileKB?: number
}

export interface Preset extends BaseRecord {
  kind: PresetKind
  name: string
  builtIn: boolean
  data: TemplateSettings | ExportFormatPreset
}

export type FileKind = 'catalog' | 'reference' | 'template' | 'slice' | 'export' | 'preview' | 'other'

export interface StoredFile extends BaseRecord {
  kind: FileKind
  name: string
  mime: string
  size: number
  width?: number
  height?: number
  blob: Blob
}

export interface Setting {
  key: string
  value: unknown
}

export interface Counter {
  key: string
  value: number
}

/** Prefixes for human-readable progressive codes. Editable in Settings. */
export interface CodePrefixes {
  client: string
  order: string
  template: string
  service: string
  catalog: Record<Category, string>
}

export const DEFAULT_CODE_PREFIXES: CodePrefixes = {
  client: 'CLT-',
  order: 'ORD-',
  template: 'TPL-',
  service: 'SRV-',
  catalog: { ych: 'YSU', custom: 'CST', badge: 'BDG' },
}

/* ---------------- Slice sets (Auto-Slicer → Export/Preview contract) ---------------- */

export interface SliceItem {
  /** Template cell index this slice came from. */
  cellIndex: number
  code: string
  name: string
  /** OrderItem id when known. */
  itemId?: UUID
  /** 'emote' or 'badge' — drives export presets. */
  assetType: 'emote' | 'badge'
  /** Square, transparent, centered master PNG (high-res) in `files`. */
  fileId: UUID
  /** Badges: tier label, used for naming ("Level1"). */
  tier?: string
}

/**
 * Output of one Auto-Slicer run. Export & Packager and the Preview Generator
 * read slices from here; they never re-run slicing.
 */
export interface SliceSet extends BaseRecord {
  orderId?: UUID
  templateId?: UUID
  clientName: string
  sourceFileId?: UUID // the uploaded Procreate PNG
  masterSize: number // px of each square master
  items: SliceItem[]
}

/* ---------------- Saved palettes (library) ---------------- */

export interface SavedPalette extends BaseRecord {
  name: string
  clientId?: UUID
  colors: PaletteColor[]
}

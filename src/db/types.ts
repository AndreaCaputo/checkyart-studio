/**
 * Data model for Checkyart Studio.
 * Every entity: UUID `id` (sync-safe), human `code`, `schemaVersion`, ISO timestamps.
 * Binaries live only in `files` and are referenced by id.
 */

export const SCHEMA_VERSION = 7

export type ISODate = string
export type UUID = string

export interface BaseRecord {
  id: UUID
  schemaVersion: number
  createdAt: ISODate
  updatedAt: ISODate
}

/* ---------------- Clients ---------------- */

export interface ClientLinks {
  vgen?: string
  twitch?: string
  instagram?: string
  /** Any other profile/social URL. */
  other: string[]
}

export interface Client extends BaseRecord {
  code: string // CLT-001
  /** Name or handle that identifies the client (the only required field). */
  name: string
  links: ClientLinks
  discord?: string // Discord username (not a URL)
  email?: string
  notes: string
  archived: boolean
  /** Language of the messages written to this client (3.1). */
  messageLang?: 'it' | 'en'
  /** @deprecated v1/v2 fields, kept on migrated rows only. Use `name`. */
  username?: string
  /** @deprecated v1/v2 field, see `name`. */
  displayName?: string
  /** @deprecated v1/v2 field. */
  platform?: string
}

/* ---------------- Catalog ---------------- */

/**
 * Hierarchy: macro-category → service (collection) → assets.
 * `kind` drives the YCH | CUSTOM switch of the commission wizard; new categories
 * can be added without schema changes.
 */
export type CategoryKind = 'ych' | 'custom'
export const CATEGORY_KIND_LABEL: Record<CategoryKind, string> = { ych: 'YCH', custom: 'Custom' }

export interface ServiceCategory extends BaseRecord {
  name: string // "YCH", "CUSTOM", "BADGES"
  kind: CategoryKind
  sortOrder: number
  archived: boolean
}

/** Stable ids of the categories seeded by the v3 migration. */
export const SEED_CATEGORY_IDS = { ych: 'cat-ych', custom: 'cat-custom', badge: 'cat-badges' } as const

/** What an asset becomes on export: drives platform formats and template labels. */
export type AssetType = 'emote' | 'badge' | 'illustration' | 'twitch' | 'other'
export const ASSET_TYPES: AssetType[] = ['emote', 'badge', 'illustration', 'twitch', 'other']
export const ASSET_TYPE_LABEL: Record<AssetType, string> = {
  emote: 'Emotes',
  badge: 'Badges',
  illustration: 'Illustrations',
  twitch: 'Twitch assets',
  other: 'Other',
}
/** Types kept at their own size and proportions: never squared, no platform formats. */
export type NativeAssetType = 'illustration' | 'twitch' | 'other'
export const NATIVE_ASSET_TYPES: NativeAssetType[] = ['illustration', 'twitch', 'other']
export const isNativeType = (t: AssetType): t is NativeAssetType => (NATIVE_ASSET_TYPES as AssetType[]).includes(t)
/** Type named by a template's free text. Emote/badge words win ("Twitch Emotes"), unknown text = emote. */
export function assetTypeFromText(text: string): AssetType {
  if (/badge/i.test(text)) return 'badge'
  if (/emote|emoji/i.test(text)) return 'emote'
  if (/illustration/i.test(text)) return 'illustration'
  if (/twitch assets?/i.test(text)) return 'twitch'
  return /^\s*assets?\s*$/i.test(text) ? 'other' : 'emote'
}

/** v1/v2 single category; kept for migration, old backups and default prefixes. */
export type Category = 'ych' | 'custom' | 'badge'
export const CATEGORY_LABEL: Record<Category, string> = { ych: 'YCH', custom: 'Custom', badge: 'Badges' }

export type CatalogStatus = 'active' | 'archived'

/** A design in the catalog (e.g. "Eating" YSU001). Linked to services via `Service.catalogItemIds`. */
export interface CatalogItem extends BaseRecord {
  /** Globally unique. Since 2.4.0 a service prefix change re-codes its assets (db/recode.ts). */
  code: string
  assetType: AssetType
  name: string
  description: string
  notes: string
  /** Optional per-asset price override; normally the price lives on the service. */
  price?: number
  tags: string[]
  status: CatalogStatus
  imageFileId?: UUID
  /** @deprecated v1/v2 field. */
  category?: Category
}

export type ServiceStatus = 'open' | 'waitlist' | 'closed' | 'draft' | 'archived'
export const SERVICE_STATUS_LABEL: Record<ServiceStatus, string> = {
  open: 'Open',
  waitlist: 'Waitlist',
  closed: 'Closed',
  draft: 'Draft',
  archived: 'Archived',
}

/* ---------- Service options (3.0). All optional: a 2.x service is valid as it is. ---------- */

export type DeliveryTime = '1w' | '2w' | '1m' | '2m' | '3m' | '4m' | '5m' | '6m'
export const DELIVERY_TIMES: DeliveryTime[] = ['1w', '2w', '1m', '2m', '3m', '4m', '5m', '6m']

/** "From N assets of this service, take X% (or X euro) off its assets." The best reached tier applies. */
export interface QuantityDiscount {
  id: UUID
  minQty: number
  type: 'pct' | 'amount'
  value: number
}

/** One purchasable extra. Empty `assetIds` = it belongs to the whole service, not to a design. */
export interface AddonOption {
  id: UUID
  name: string
  subtitle: string
  price: number
  /** Price as a percentage of the asset price (3.2); when set, `price` is ignored. */
  pct?: number
  assetIds: UUID[]
}

export interface AddonGroup {
  id: UUID
  title: string
  subtitle: string
  /** single = the client picks at most one option of the group; multiple = any number. */
  choice: 'single' | 'multiple'
  options: AddonOption[]
}

/** A free change to the original design, e.g. "Hat color change (max. 3 colors)". */
export interface Customizable {
  id: UUID
  name: string
  note: string
  maxColors?: number
  assetIds: UUID[]
}

export interface PackageFile {
  id: UUID
  name: string
  fileId: UUID
}

/** Deliverable: a ready-made group of files handed over with the commission (often free). */
export interface ServicePackage {
  id: UUID
  name: string
  description: string
  price: number // 0 = free
  /** Selected automatically when the service enters a commission. */
  included: boolean
  files: PackageFile[]
}

export type LicenseKey = 'personal' | 'content' | 'merch'
export const LICENSE_KEYS: LicenseKey[] = ['personal', 'content', 'merch']
export const LICENSE_LABEL: Record<LicenseKey, string> = {
  personal: 'Personal',
  content: 'Commercial Content',
  merch: 'Commercial Merchandising',
}

export interface ServiceLicense {
  key: LicenseKey
  enabled: boolean
  /** Surcharge on this service's subtotal; 100 = +100%. */
  pct: number
  /** Fixed surcharge in euros, once per service (3.2); when set, `pct` is 0. */
  fee?: number
}

/** What makes a commission take a slot: its request, accepting it, or its first payment. */
export type SlotMode = 'request' | 'proposal' | 'paid'
export const SLOT_MODES: SlotMode[] = ['request', 'proposal', 'paid']

/**
 * Automatic opening and closing (3.2). Times are local ("YYYY-MM-DDTHH:mm") in `tz`, like
 * `Deadline`. The resulting status is derived, never stored: see lib/queue.
 */
export interface ServiceTimer {
  tz: string
  start?: string
  startStatus: 'open' | 'waitlist'
  end?: string
  endStatus: 'waitlist' | 'closed'
}

/** A sellable service / collection, e.g. "Summer YCH", grouping assets. */
export interface Service extends BaseRecord {
  code: string // SRV-001
  categoryId: UUID
  name: string
  description: string
  price?: number // "From" price: price of one asset
  assetType: AssetType
  /** Asset code prefix inherited by new assets of this service, e.g. "YSU". */
  prefix: string
  /** Ordered asset ids (many-to-many: an asset may sit in several services). */
  catalogItemIds: UUID[]
  coverFileId?: UUID
  status: ServiceStatus
  sortOrder: number
  /** Max concurrent commissions; undefined = unlimited. */
  slots?: number
  /** Missing = 'proposal', the only behaviour before 3.2. */
  slotMode?: SlotMode
  timer?: ServiceTimer
  /** YCH or Custom, only when it differs from its folder (3.2): see `serviceKind`. */
  kind?: CategoryKind
  /** What an open service shows by itself while all slots are taken (default: waitlist). */
  whenFull?: 'waitlist' | 'closed'
  deliveryTime?: DeliveryTime
  /** Revisions included in the price (3.1); undefined = not stated. */
  revisionsIncluded?: number
  quantityDiscounts?: QuantityDiscount[]
  addonGroups?: AddonGroup[]
  customizables?: Customizable[]
  packages?: ServicePackage[]
  /** Missing = defaults, see `licensesOf` in lib/serviceOptions. */
  licenses?: ServiceLicense[]
  /** @deprecated v1/v2 field. */
  category?: Category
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
/** Nothing left to do: these commissions no longer protect a service from deletion. */
export const FINISHED_STATUSES: OrderStatus[] = [...COMPLETED_STATUSES, 'archived']

export type Platform = 'twitch' | 'discord' | 'youtube'
export const PLATFORMS: Platform[] = ['twitch', 'discord', 'youtube']
export const PLATFORM_LABEL: Record<Platform, string> = {
  twitch: 'Twitch',
  discord: 'Discord',
  youtube: 'YouTube',
}

/** An add-on the client bought (snapshot: later service edits never change it). */
export interface ChosenAddon {
  groupId: UUID
  optionId: UUID
  name: string
  price: number
  qty: number
}

/** What the client chose for one customizable of one asset. */
export interface ChosenCustomization {
  customizableId: UUID
  name: string
  value: string
  colors: string[] // #RRGGBB
}

/** A deliverable attached to the commission (snapshot of the file list). */
export interface ChosenPackage {
  packageId: UUID
  name: string
  price: number
  files: PackageFile[]
}

/** Choices that concern one service of the cart as a whole. */
export interface ServiceSelection {
  /** Absent for lines without a service. */
  serviceId?: UUID
  license: { key: LicenseKey; pct: number; fee?: number }
  discounts: QuantityDiscount[]
  addons: ChosenAddon[]
  packages: ChosenPackage[]
  /** Revisions the service included at order time (3.1). */
  revisionsIncluded?: number
}

/** One requested asset inside an order: a cart line, snapshotted at order time. */
export interface OrderItem {
  id: UUID
  /** Catalog asset; absent for free-form custom expressions. */
  catalogItemId?: UUID
  code: string // asset code shown on template cells, e.g. YSU001 or E01
  name: string // expression / design name, e.g. "Eating"
  notes: string
  /** Badges: tier label (e.g. "1 month") and variant. */
  tier?: string
  variant?: string
  /** Service this line was added from (snapshot of its name below). */
  serviceId?: UUID
  serviceName: string
  assetType: AssetType
  kind: CategoryKind
  /** Agreed price of this line at order time (snapshot). */
  unitPrice: number
  /** Add-ons and free customizations of this asset (3.0). */
  addons?: ChosenAddon[]
  customizations?: ChosenCustomization[]
}

export type RushLevel = 'standard' | 'week' | 'express'
export const RUSH_LABEL: Record<RushLevel, string> = {
  standard: 'Standard',
  week: 'Less than 1 week',
  express: '1–3 days',
}

export type PrivacyOption = 'public' | 'final_only' | 'nda' | 'other'
export const PRIVACY_LABEL: Record<PrivacyOption, string> = {
  public: 'Publicly stream / share the work with credit',
  final_only: 'Not while WIP, but final work is OK',
  nda: 'NDA Required',
  other: 'Other',
}

/** Surcharges in force when the order was priced (snapshot; editable in Settings for new orders). */
export interface PricingRules {
  commercialPct: number // 100 = +100% of base
  ndaFee: number // fixed amount
  rushPct: { week: number; express: number }
}

export const DEFAULT_PRICING_RULES: PricingRules = { commercialPct: 100, ndaFee: 100, rushPct: { week: 50, express: 100 } }

/** Deadline as a calendar date in the artist's IANA timezone (DST-safe). */
export interface Deadline {
  date: string // YYYY-MM-DD
  tz: string // e.g. "Europe/Rome"
}

export interface PaletteColor {
  id: UUID
  hex: string // #RRGGBB
  name: string
  notes: string
}

/** Money received for a commission (3.1). */
export interface Payment {
  id: UUID
  /** Euros, always > 0. */
  amount: number
  /** Calendar day in the artist's timezone, YYYY-MM-DD. */
  date: string
  note: string
}

/** Step the artwork is at; independent from the commission status (3.1). */
export type OrderPhase = 'sketch' | 'color' | 'final'
export const ORDER_PHASES: OrderPhase[] = ['sketch', 'color', 'final']

/** One round of changes asked by the client (3.1). */
export interface Revision {
  id: UUID
  at: ISODate
  phase?: OrderPhase
  note: string
}

export interface Order extends BaseRecord {
  code: string // ORD-0001
  clientId: UUID
  status: OrderStatus
  /** Cart: lines may come from several services. */
  items: OrderItem[]
  platforms: Platform[]
  palette: PaletteColor[]
  referenceFileIds: UUID[]
  notes: string
  templateIds: UUID[]
  generatedFileIds: UUID[]
  deadline?: Deadline
  rush: RushLevel
  /**
   * Any line has a Commercial Merchandising license. Drives the price only on orders
   * without `serviceSelections` (made before 3.0).
   */
  commercial: boolean
  /** One entry per service in the cart. Missing on orders made before 3.0. */
  serviceSelections?: ServiceSelection[]
  privacy: { option: PrivacyOption; notes: string }
  /** Rules snapshot used to price this order. */
  pricingRules: PricingRules
  /** Manual final price; the computed breakdown is kept alongside. */
  priceOverride?: number
  /** Final agreed total (override, else computed). Stored for listings and stats. */
  totalPrice?: number
  statusHistory: { status: OrderStatus; at: ISODate }[]
  /** Missing on commissions made before 3.1: see lib/payments. */
  payments?: Payment[]
  /** Undefined = not started. */
  phase?: OrderPhase
  revisions?: Revision[]
  /** Overrides what the services include. */
  revisionsIncluded?: number
  /** @deprecated v1/v2 fields (single category / service per order). */
  category?: Category
  serviceId?: UUID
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
  /** Client's choices for this asset ("Hat: cap · #FFAA00"), printed under the name. */
  note?: string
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

export type FileKind = 'catalog' | 'reference' | 'package' | 'template' | 'slice' | 'export' | 'preview' | 'portfolio' | 'other'

export interface StoredFile extends BaseRecord {
  kind: FileKind
  /** Content hash (hex) used to detect re-uploads of the same image. */
  hash?: string
  name: string
  mime: string
  size: number
  width?: number
  height?: number
  blob: Blob
}

/**
 * A work shown in the portfolio. Everything here may be seen by clients when `visible`:
 * never add internal notes or client data (see lib/publicPortfolio.ts).
 */
export interface PortfolioWork extends BaseRecord {
  title: string
  description: string
  tags: string[]
  /** YYYY-MM-DD */
  date?: string
  visible: boolean
  sortOrder: number
  /** Copy for the screen (not the original artwork) and its small version for grids. */
  fileId: UUID
  thumbFileId: UUID
}

export interface Setting {
  key: string
  value: unknown
}

export interface Counter {
  key: string
  value: number
}

/**
 * Prefixes for human-readable progressive codes. Editable in Settings.
 * Asset prefixes live on each service (`Service.prefix`); `catalog` holds the ones of
 * assets not linked to any service (`custom` for everything but badges).
 */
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
  // `ych` is only read when data older than v3 is migrated.
  catalog: { ych: 'YSU', custom: 'A', badge: 'BDG' },
}

export interface AboutSection {
  title: string
  text: string
}

/** Artist profile (Settings). Name, bio, links and the optional fields feed the public site. */
export interface ArtistProfile {
  name: string
  timezone: string // IANA
  bio: string
  links: { label: string; url: string }[]
  /** Everything below goes on the public site, and is optional. Images are ids in `files`. */
  avatarFileId?: UUID
  bannerFileId?: UUID
  /** Which part of a tall banner stays in view: 0 = top, 100 = bottom. Missing = 50. */
  bannerY?: number
  /** Where clients write. Older profiles keep it inside the bio. */
  email?: string
  /** The "About me" page of the public site: as many titled texts as wanted, and one picture. */
  about?: AboutSection[]
  /** Terms of service of the public site, accepted by clients before they ask for a commission. */
  terms?: AboutSection[]
  aboutFileId?: UUID
  /** Show the artist's local time (and so the time zone) to clients. */
  showLocalTime?: boolean
  /** Commission availability shown to clients (display/state only; does not change services). */
  studioStatus: StudioStatus
}

export type StudioStatus = 'open' | 'waitlist' | 'closed'
export const STUDIO_STATUSES: StudioStatus[] = ['open', 'waitlist', 'closed']
export const STUDIO_STATUS_LABEL: Record<StudioStatus, string> = {
  open: 'Open',
  waitlist: 'Waitlist',
  closed: 'Closed',
}

/* ---------------- Slice sets (Auto-Slicer → Export/Preview contract) ---------------- */

export interface SliceItem {
  /** Template cell index this slice came from. */
  cellIndex: number
  code: string
  name: string
  /** OrderItem id when known. */
  itemId?: UUID
  /** Emotes and badges follow the platform presets; native types are exported as they are. */
  assetType: AssetType
  /** Master PNG in `files`: square, transparent and centered, or the original crop for native types. */
  fileId: UUID
  /** Twitch assets: export at the info panel width instead of the original size. */
  panel?: boolean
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

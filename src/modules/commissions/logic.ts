/** Pure commission logic (no React, no DB): cart, platforms, validation, colors. */
import type {
  AssetType,
  CatalogItem,
  CategoryKind,
  ChosenAddon,
  ChosenCustomization,
  DeliveryTime,
  ExportFormatPreset,
  Order,
  OrderItem,
  Platform,
  QuantityDiscount,
  Service,
} from '@/db/types'
import { DELIVERY_TIMES, PLATFORMS } from '@/db/types'
import { uuid } from '@/db/records'
import { itemChoicesKey, syncSelections } from '@/lib/serviceOptions'
import { t } from '@/i18n'

export const uid = uuid

/* ---------------- Wizard steps ---------------- */

export const STEPS = [
  { key: 'client', get label() { return t('commissions.step.client') } },
  { key: 'assets', get label() { return t('commissions.step.assets') } },
  { key: 'platforms', get label() { return t('commissions.step.platforms') } },
  { key: 'details', get label() { return t('commissions.step.details') } },
  { key: 'terms', get label() { return t('commissions.step.terms') } },
] as const
export type StepKey = (typeof STEPS)[number]['key']
/** 'review' was step 5 before 2.5.0: old links land on Terms & Pricing. */
export const stepIndex = (k: string | null): number => Math.max(0, STEPS.findIndex((s) => s.key === (k === 'review' ? 'terms' : k)))

/* ---------------- Cart ---------------- */

/** Price of one asset of a service: per-asset override, else the service price. */
export const unitPriceOf = (asset: Pick<CatalogItem, 'price'> | undefined, service: Pick<Service, 'price'> | undefined) =>
  asset?.price ?? service?.price ?? 0

/** A cart line for a catalog asset, snapshotting service, type and price. */
export function lineFromAsset(asset: CatalogItem, service: Service | undefined, kind: CategoryKind): OrderItem {
  const assetType = service?.assetType ?? asset.assetType
  return {
    id: uid(),
    catalogItemId: asset.id,
    code: asset.code,
    name: asset.name,
    notes: '',
    serviceId: service?.id,
    // Stored snapshot: fixed text, never the UI language (data must not change with it). i18n-ignore
    serviceName: service?.name ?? 'Senza servizio', // i18n-ignore
    assetType,
    kind,
    unitPrice: unitPriceOf(asset, service),
  }
}

/** A free-form line (custom expression / badge without a catalog design). */
export function freeLine(service: Service | undefined, kind: CategoryKind, assetType: AssetType, name: string): OrderItem {
  return {
    id: uid(),
    code: '',
    name,
    notes: '',
    serviceId: service?.id,
    // Stored snapshot: fixed text, never the UI language.
    serviceName: service?.name ?? (assetType === 'badge' ? 'Custom Badges' : 'Custom Emotes'),
    assetType,
    kind,
    unitPrice: service?.price ?? 0,
  }
}

/** Codes for free-form lines: E01, E02… for emotes and B01… for badges, in cart order. */
export function renumberFreeItems(items: OrderItem[]): OrderItem[] {
  const n = { emote: 0, badge: 0 }
  return items.map((it) => {
    if (it.catalogItemId) return it
    const k = it.assetType === 'badge' ? 'badge' : 'emote'
    n[k]++
    return { ...it, code: `${k === 'badge' ? 'B' : 'E'}${String(n[k]).padStart(2, '0')}` }
  })
}

/** Badge lines get a default tier label (Level1…) when they have none. */
export function withDefaultTiers(items: OrderItem[]): OrderItem[] {
  let n = 0
  return items.map((it) => {
    if (it.assetType !== 'badge') return it
    n++
    return it.tier ? it : { ...it, tier: `Level${n}`, variant: it.variant ?? '' }
  })
}

const normalize = (items: OrderItem[]) => withDefaultTiers(renumberFreeItems(items))

/** Add a line. Repeating the same design is allowed (Eating × 2). */
export const addLine = (items: OrderItem[], line: OrderItem) => normalize([...items, line])

/**
 * Add a line of a service and make sure the order holds that service's choices
 * (included packages, discounts, license) from its first asset on.
 */
export function addServiceLine(
  o: Pick<Order, 'items' | 'serviceSelections'>,
  line: OrderItem,
  service: Service | undefined,
): Pick<Order, 'items' | 'serviceSelections'> {
  const items = addLine(o.items, line)
  return { items, serviceSelections: syncSelections(items, o.serviceSelections ?? [], service ? [service] : []) }
}

/** Remove one unit of an asset from a service (the most recently added). */
export function removeOne(items: OrderItem[], catalogItemId: string, serviceId: string | undefined): OrderItem[] {
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i].catalogItemId === catalogItemId && items[i].serviceId === serviceId)
      return normalize(items.filter((_, j) => j !== i))
  }
  return items
}

export const removeLine = (items: OrderItem[], id: string) => normalize(items.filter((i) => i.id !== id))
export const removeService = (items: OrderItem[], serviceId: string | undefined) =>
  normalize(items.filter((i) => i.serviceId !== serviceId))
export const patchLine = (items: OrderItem[], id: string, patch: Partial<OrderItem>) =>
  items.map((i) => (i.id === id ? { ...i, ...patch } : i))

export function countOf(items: OrderItem[], catalogItemId: string, serviceId: string | undefined): number {
  return items.filter((i) => i.catalogItemId === catalogItemId && i.serviceId === serviceId).length
}

export interface CartRow {
  key: string
  catalogItemId?: string
  code: string
  name: string
  qty: number
  ids: string[]
  unitPrice: number
  assetType: AssetType
  addons: ChosenAddon[]
  customizations: ChosenCustomization[]
}

export interface CartGroup {
  key: string
  serviceId?: string
  serviceName: string
  kind: CategoryKind
  rows: CartRow[]
  subtotal: number
  count: number
}

/** Cart grouped by service; the same design repeated becomes one row with qty. */
export function groupCart(items: OrderItem[]): CartGroup[] {
  const groups = new Map<string, CartGroup>()
  for (const it of items) {
    const gk = `${it.serviceId ?? '-'}|${it.serviceName}`
    let g = groups.get(gk)
    if (!g) {
      g = { key: gk, serviceId: it.serviceId, serviceName: it.serviceName, kind: it.kind, rows: [], subtotal: 0, count: 0 }
      groups.set(gk, g)
    }
    g.subtotal += it.unitPrice
    g.count++
    const rk = it.catalogItemId ? `a:${it.catalogItemId}:${itemChoicesKey(it)}` : `f:${it.id}`
    const row = g.rows.find((r) => r.key === rk)
    if (row) {
      row.qty++
      row.ids.push(it.id)
    } else {
      g.rows.push({
        key: rk,
        catalogItemId: it.catalogItemId,
        code: it.code,
        name: it.name,
        qty: 1,
        ids: [it.id],
        unitPrice: it.unitPrice,
        assetType: it.assetType,
        addons: it.addons ?? [],
        customizations: it.customizations ?? [],
      })
    }
  }
  for (const g of groups.values()) g.subtotal = Math.round(g.subtotal * 100) / 100
  return [...groups.values()]
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list
  const next = list.slice()
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

/* ---------------- Discounts and delivery ---------------- */

/** The first tier not reached yet (the smallest quantity above `count`). */
export function nextDiscount(discounts: QuantityDiscount[] | undefined, count: number): QuantityDiscount | undefined {
  return (discounts ?? []).filter((d) => d.minQty > count && d.value > 0).sort((a, b) => a.minQty - b.minQty)[0]
}

/** The longest delivery time among the services, if any has one. */
export function longestDelivery(services: Pick<Service, 'deliveryTime'>[]): DeliveryTime | undefined {
  const rank = Math.max(-1, ...services.map((s) => (s.deliveryTime ? DELIVERY_TIMES.indexOf(s.deliveryTime) : -1)))
  return DELIVERY_TIMES[rank]
}

/** Deadline date (YYYY-MM-DD) counted from `today`; a month end clamps (31 Jan + 1m = 28/29 Feb). */
export function deadlineFromDelivery(today: string, time: DeliveryTime): string {
  const [y, m, d] = today.split('-').map(Number)
  const n = Number(time.slice(0, -1))
  const date = time.endsWith('w')
    ? new Date(Date.UTC(y, m - 1, d + n * 7))
    : new Date(Date.UTC(y, m - 1 + n, Math.min(d, new Date(Date.UTC(y, m + n, 0)).getUTCDate())))
  return date.toISOString().slice(0, 10)
}

/* ---------------- Platforms (depend on the cart) ---------------- */

export interface PlatformOption {
  platform: Platform
  formats: { assetType: ExportFormatPreset['assetType']; sizes: string; maxFileKB?: number }[]
}

/** Platforms that have an export format for at least one asset type in the cart. */
export function platformOptions(items: Pick<OrderItem, 'assetType'>[], specs: ExportFormatPreset[]): PlatformOption[] {
  const types = [...new Set(items.map((i) => i.assetType))].sort() as AssetType[]
  return PLATFORMS.map((platform) => ({
    platform,
    formats: types.flatMap((assetType) => {
      const s = specs.find((x) => x.platform === platform && x.assetType === assetType)
      return s ? [{ assetType: s.assetType, sizes: s.sizes.map((z) => z.label).join(' / ') + ' px', maxFileKB: s.maxFileKB }] : []
    }),
  })).filter((o) => o.formats.length > 0)
}

/** Selected platforms that are still relevant for the cart. */
export const effectivePlatforms = (selected: Platform[], options: PlatformOption[]) =>
  selected.filter((p) => options.some((o) => o.platform === p))

export function togglePlatform(list: Platform[], p: Platform): Platform[] {
  return list.includes(p) ? list.filter((x) => x !== p) : [...list, p]
}

/* ---------------- Validation ---------------- */

export interface ValidationIssue {
  step: StepKey
  message: string
}

export function validateOrder(
  o: Pick<Order, 'clientId' | 'items' | 'platforms' | 'privacy'>,
  options?: PlatformOption[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!o.clientId) issues.push({ step: 'client', message: t('commissions.validation.client') })
  if (!o.items.length) issues.push({ step: 'assets', message: t('commissions.validation.items') })
  if (o.items.some((i) => !i.name.trim())) issues.push({ step: 'assets', message: t('commissions.validation.itemName') })
  const platforms = options ? effectivePlatforms(o.platforms, options) : o.platforms
  // Illustrations and other types have no platform formats: nothing to choose there.
  if (o.items.length && !platforms.length && (!options || options.length)) issues.push({ step: 'platforms', message: t('commissions.validation.platform') })
  if (o.privacy.option === 'other' && !o.privacy.notes.trim())
    issues.push({ step: 'terms', message: t('commissions.validation.privacy') })
  return issues
}

/* ---------------- Colors ---------------- */

/** Normalize user-typed hex: "b9a8ea" / "#B9A8EA" / "#abc" → "#B9A8EA". Returns null if invalid. */
export function normalizeHex(input: string): string | null {
  let h = input.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((c) => c + c).join('')
  return /^[0-9a-f]{6}$/i.test(h) ? `#${h.toUpperCase()}` : null
}

export const rgbToHex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()

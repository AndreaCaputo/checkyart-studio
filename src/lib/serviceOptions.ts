/**
 * Service options (3.0) and the client's choices inside a commission. Pure functions:
 * the editor, the wizard, the recap, the template and the export all read from here.
 */
import {
  DEFAULT_PRICING_RULES,
  LICENSE_KEYS,
  type AddonGroup,
  type AddonOption,
  type CategoryKind,
  type ChosenAddon,
  type ChosenCustomization,
  type ChosenPackage,
  type Customizable,
  type LicenseKey,
  type Order,
  type OrderItem,
  type PackageFile,
  type PricingRules,
  type Service,
  type ServiceCategory,
  type ServiceLicense,
  type ServicePackage,
  type ServiceSelection,
  type UUID,
} from '@/db/types'

type Rules = Pick<PricingRules, 'commercialPct'>

/* ---------------- Licenses ---------------- */

/** Personal is always available; Commercial Content is normally included in the base price. */
export function defaultLicenses(rules: Rules = DEFAULT_PRICING_RULES): ServiceLicense[] {
  return [
    { key: 'personal', enabled: true, pct: 0 },
    { key: 'content', enabled: true, pct: 0 },
    { key: 'merch', enabled: true, pct: rules.commercialPct },
  ]
}

/** Licenses of a service in fixed order; services saved before 3.0 get the defaults. */
export function licensesOf(s: Pick<Service, 'licenses'> | undefined, rules?: Rules): ServiceLicense[] {
  const def = defaultLicenses(rules)
  if (!s?.licenses) return def
  return LICENSE_KEYS.map((k, i) => {
    const own = s.licenses!.find((l) => l.key === k) ?? def[i]
    return k === 'personal' ? { ...own, enabled: true } : own
  })
}

/** Extra cost of a license, "+50%" or "+€30.00" (formatted by the caller); undefined = included. */
export const licenseExtra = (l: { pct: number; fee?: number }, euro: (n: number) => string): string | undefined =>
  l.fee !== undefined ? (l.fee > 0 ? `+${euro(l.fee)}` : undefined) : l.pct > 0 ? `+${l.pct}%` : undefined

/** YCH or Custom: the service's own choice, else its folder's. */
export const serviceKind = (s: Pick<Service, 'kind'>, category: Pick<ServiceCategory, 'kind'> | undefined): CategoryKind =>
  s.kind ?? category?.kind ?? 'custom'

/* ---------------- Which options concern an asset ---------------- */

type Linked = { assetIds: UUID[] }
export const isForWholeService = (o: Linked) => o.assetIds.length === 0
export const isForAsset = (o: Linked, assetId: UUID | undefined) => !!assetId && o.assetIds.includes(assetId)

/** Groups reduced to the options matching `keep`; empty groups are dropped. */
function groupsWith(groups: AddonGroup[] | undefined, keep: (o: AddonOption) => boolean): AddonGroup[] {
  return (groups ?? []).map((g) => ({ ...g, options: g.options.filter(keep) })).filter((g) => g.options.length > 0)
}
export const addonsForAsset = (s: Pick<Service, 'addonGroups'> | undefined, assetId: UUID | undefined) =>
  groupsWith(s?.addonGroups, (o) => isForAsset(o, assetId))
export const addonsForService = (s: Pick<Service, 'addonGroups'> | undefined) => groupsWith(s?.addonGroups, isForWholeService)

/** Customizations are always about a design, so the service-wide ones apply to every asset. */
export const customizablesForAsset = (s: Pick<Service, 'customizables'> | undefined, assetId: UUID | undefined): Customizable[] =>
  (s?.customizables ?? []).filter((c) => isForWholeService(c) || isForAsset(c, assetId))

/* ---------------- Editing references ---------------- */

type Options = Pick<Service, 'addonGroups' | 'customizables'>

/**
 * Rewrite asset references. `map` returns the new id, or undefined to drop it. An option
 * whose last asset disappears is removed: with no assets it would silently apply to everything.
 */
export function remapOptionAssets<T extends Options>(o: T, map: (id: UUID) => UUID | undefined): T {
  const fix = <X extends Linked>(list: X[]): X[] =>
    list.flatMap((x) => {
      if (!x.assetIds.length) return [x]
      const assetIds = [...new Set(x.assetIds.map(map).filter((id): id is UUID => !!id))]
      return assetIds.length ? [{ ...x, assetIds }] : []
    })
  return {
    ...o,
    addonGroups: o.addonGroups?.map((g) => ({ ...g, options: fix(g.options) })),
    customizables: o.customizables && fix(o.customizables),
  }
}

/* ---------------- Choices (snapshots) ---------------- */

/** Euros of an add-on; `base` = price of the asset (or of one asset, for service-wide add-ons). */
export const addonPrice = (o: Pick<AddonOption, 'price' | 'pct'>, base: number): number =>
  o.pct !== undefined ? Math.round(base * o.pct) / 100 : o.price

export const chooseAddon = (g: AddonGroup, o: AddonOption, base = 0, qty = 1): ChosenAddon => ({
  groupId: g.id,
  optionId: o.id,
  name: o.name,
  price: addonPrice(o, base),
  qty,
})

/** Toggle an option, honouring the group's single/multiple choice. */
export function toggleAddon(list: ChosenAddon[] | undefined, g: AddonGroup, o: AddonOption, base = 0): ChosenAddon[] {
  const cur = list ?? []
  if (cur.some((a) => a.optionId === o.id)) return cur.filter((a) => a.optionId !== o.id)
  return [...(g.choice === 'single' ? cur.filter((a) => a.groupId !== g.id) : cur), chooseAddon(g, o, base)]
}

export const setAddonQty = (list: ChosenAddon[] | undefined, optionId: UUID, qty: number): ChosenAddon[] =>
  (list ?? []).flatMap((a) => (a.optionId !== optionId ? [a] : qty > 0 ? [{ ...a, qty }] : []))

/** Pick or drop a customization. Picked without details yet, it stays in the order by name. */
export const toggleCustomization = (list: ChosenCustomization[] | undefined, c: Customizable): ChosenCustomization[] =>
  (list ?? []).some((x) => x.customizableId === c.id)
    ? (list ?? []).filter((x) => x.customizableId !== c.id)
    : [...(list ?? []), { customizableId: c.id, name: c.name, value: '', colors: [] }]

/** Write one customization, adding it when it was not picked yet. */
export function setCustomization(
  list: ChosenCustomization[] | undefined,
  c: Customizable,
  patch: Partial<Pick<ChosenCustomization, 'value' | 'colors'>>,
): ChosenCustomization[] {
  const cur = list ?? []
  const old = cur.find((x) => x.customizableId === c.id)
  const next: ChosenCustomization = { customizableId: c.id, name: c.name, value: old?.value ?? '', colors: old?.colors ?? [], ...patch }
  if (c.maxColors !== undefined) next.colors = next.colors.slice(0, c.maxColors)
  return old ? cur.map((x) => (x === old ? next : x)) : [...cur, next]
}

export const choosePackage = (p: ServicePackage): ChosenPackage => ({
  packageId: p.id,
  name: p.name,
  price: p.price,
  files: p.files.map((f) => ({ ...f })),
})

export const togglePackage = (list: ChosenPackage[], p: ServicePackage): ChosenPackage[] =>
  list.some((x) => x.packageId === p.id) ? list.filter((x) => x.packageId !== p.id) : [...list, choosePackage(p)]

/** Choices a service starts with: Personal license, its discounts, its included packages. */
export function newSelection(service: Service | undefined): ServiceSelection {
  return {
    serviceId: service?.id,
    license: { key: 'personal', pct: licensesOf(service).find((l) => l.key === 'personal')?.pct ?? 0 },
    discounts: service?.quantityDiscounts ?? [],
    addons: [],
    packages: (service?.packages ?? []).filter((p) => p.included).map(choosePackage),
    ...(service?.revisionsIncluded !== undefined ? { revisionsIncluded: service.revisionsIncluded } : {}),
  }
}

/** Keep exactly one selection per service in the cart (drops removed services, adds missing ones). */
export function syncSelections(items: OrderItem[], selections: ServiceSelection[], services: Service[] = []): ServiceSelection[] {
  const ids = [...new Set(items.map((i) => i.serviceId))]
  return ids.map((id) => selections.find((x) => x.serviceId === id) ?? { ...newSelection(services.find((s) => s.id === id)), serviceId: id })
}

export const patchSelection = (
  selections: ServiceSelection[],
  serviceId: UUID | undefined,
  patch: Partial<Omit<ServiceSelection, 'serviceId'>>,
): ServiceSelection[] => selections.map((x) => (x.serviceId === serviceId ? { ...x, ...patch } : x))

export const hasMerch = (selections: ServiceSelection[]) => selections.some((x) => x.license.key === 'merch')

/**
 * Selections equivalent to a pre-3.0 order, so it can be edited with the new steps while
 * keeping the same total: no discounts, no packages, its old commercial surcharge.
 */
export function selectionsFromLegacy(o: Pick<Order, 'items' | 'commercial' | 'pricingRules'>): ServiceSelection[] {
  const license: { key: LicenseKey; pct: number } = o.commercial
    ? { key: 'merch', pct: o.pricingRules.commercialPct }
    : { key: 'personal', pct: 0 }
  return [...new Set(o.items.map((i) => i.serviceId))].map((serviceId) => ({ serviceId, license, discounts: [], addons: [], packages: [] }))
}

/* ---------------- Reading the choices back ---------------- */

export const customizationText = (c: ChosenCustomization) => {
  const details = [c.value.trim(), c.colors.join(' ')].filter(Boolean).join(' ')
  return details ? `${c.name}: ${details}` : c.name
}
export const addonText = (a: ChosenAddon) => (a.qty > 1 ? `${a.name} ×${a.qty}` : a.name)

/** Everything chosen for one asset, as a short line ("Hat change · Watermelon color: #FF0000"). */
export const itemChoicesText = (i: Pick<OrderItem, 'addons' | 'customizations'>): string =>
  [...(i.addons ?? []).map(addonText), ...(i.customizations ?? []).map(customizationText)].join(' · ')

/** Same design with different choices must not be merged into one "×2" row. */
export const itemChoicesKey = (i: Pick<OrderItem, 'addons' | 'customizations'>): string =>
  JSON.stringify([(i.addons ?? []).map((a) => [a.optionId, a.qty]), (i.customizations ?? []).map((c) => [c.customizableId, c.value, c.colors])])

export const orderPackages = (o: Pick<Order, 'serviceSelections'>): ChosenPackage[] => (o.serviceSelections ?? []).flatMap((x) => x.packages)
export const packageFileCount = (list: { files: PackageFile[] }[]) => list.reduce((n, p) => n + p.files.length, 0)

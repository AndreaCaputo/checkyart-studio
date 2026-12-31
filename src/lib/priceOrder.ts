/**
 * Order pricing. Pure (no texts, no database): the public site uses it for its estimates.
 *
 * Per service in the cart (3.0, orders with `serviceSelections`):
 *   assets    = Σ line prices (each line's snapshot `unitPrice`)
 *   discount  = best quantity discount reached by the number of assets
 *   addons    = add-ons of the single assets + add-ons of the whole service
 *   packages  = paid deliverables (free ones add 0)
 *   subtotal  = assets − discount + addons + packages
 *   license   = subtotal × license surcharge, or its fixed fee once per service (3.2)
 *
 * Whole order:
 *   base      = Σ assets        commercial = Σ license
 *   privacy   = ndaFee                             (fixed, only if "NDA Required")
 *   rush      = (Σ subtotal + commercial) × rushPct (Less than 1 week / 1–3 days)
 *   total     = Σ subtotal + commercial + privacy + rush
 *
 * Orders made before 3.0 have no `serviceSelections`: commercial = base × commercialPct when
 * `commercial` is on, exactly as before, so their totals never change.
 *
 * Rush never applies to the fixed privacy fee, and no surcharge is applied to itself. A manual
 * final price (`priceOverride`) replaces the total but the breakdown is kept for transparency.
 * Example: base 100, commercial +100%, NDA 100, rush +50% → 100+100+100+100 = 400.
 */
import type { LicenseKey, Order, PricingRules, QuantityDiscount, RushLevel, UUID } from '@/db/types'

export interface ServicePrice {
  serviceId?: UUID
  serviceName: string
  count: number
  assets: number
  discount: number
  addons: number
  packages: number
  subtotal: number
  licenseKey: LicenseKey
  licensePct: number
  /** Fixed fee instead of a percentage. */
  licenseFee?: number
  license: number
}

export interface PriceBreakdown {
  /** Assets only, before discounts and extras. */
  base: number
  discount: number
  addons: number
  packages: number
  commercial: number
  /** Surcharge percentage; undefined when services in the cart have different ones. */
  commercialPct: number | undefined
  privacy: number
  rush: number
  rushPct: number
  /** Total from the rules. */
  computed: number
  /** Final price: manual override when set, else `computed`. */
  total: number
  overridden: boolean
  services: ServicePrice[]
}

export type PricedOrder = Pick<
  Order,
  'items' | 'commercial' | 'privacy' | 'rush' | 'pricingRules' | 'priceOverride' | 'serviceSelections'
>

const cents = (n: number) => Math.round(n * 100) / 100
const num = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)

export function rushPctFor(rush: RushLevel, rules: PricingRules): number {
  return rush === 'week' ? rules.rushPct.week : rush === 'express' ? rules.rushPct.express : 0
}

/** The discount in force for `count` assets: the highest quantity reached. */
export function reachedDiscount(discounts: QuantityDiscount[] | undefined, count: number): QuantityDiscount | undefined {
  return (discounts ?? []).filter((d) => d.minQty > 0 && count >= d.minQty).sort((a, b) => b.minQty - a.minQty)[0]
}

/** The first tier not reached yet (the smallest quantity above `count`). */
export function nextDiscount(discounts: QuantityDiscount[] | undefined, count: number): QuantityDiscount | undefined {
  return (discounts ?? []).filter((d) => d.minQty > count && d.value > 0).sort((a, b) => a.minQty - b.minQty)[0]
}

const sumAddons = (list: { price: number; qty: number }[] | undefined) =>
  (list ?? []).reduce((n, a) => n + num(a.price) * Math.max(1, num(a.qty) || 1), 0)

function servicePrices(o: PricedOrder): ServicePrice[] {
  const groups = new Map<UUID | undefined, Order['items']>()
  for (const it of o.items) groups.set(it.serviceId, [...(groups.get(it.serviceId) ?? []), it])
  return [...groups].map(([serviceId, items]) => {
    const sel = o.serviceSelections?.find((x) => x.serviceId === serviceId)
    const assets = items.reduce((n, i) => n + num(i.unitPrice), 0)
    const d = reachedDiscount(sel?.discounts, items.length)
    const discount = !d ? 0 : cents(Math.min(assets, Math.max(0, d.type === 'pct' ? (assets * num(d.value)) / 100 : num(d.value))))
    const addons = items.reduce((n, i) => n + sumAddons(i.addons), 0) + sumAddons(sel?.addons)
    const packages = (sel?.packages ?? []).reduce((n, p) => n + num(p.price), 0)
    const subtotal = cents(assets - discount + addons + packages)
    const legacy = !o.serviceSelections
    const licenseKey: LicenseKey = legacy ? (o.commercial ? 'merch' : 'personal') : (sel?.license.key ?? 'personal')
    const licensePct = legacy ? (o.commercial ? o.pricingRules.commercialPct : 0) : num(sel?.license.pct)
    const licenseFee = legacy ? undefined : sel?.license.fee
    return {
      serviceId,
      serviceName: items[0].serviceName,
      count: items.length,
      assets: cents(assets),
      discount,
      addons: cents(addons),
      packages: cents(packages),
      subtotal,
      licenseKey,
      licensePct,
      licenseFee,
      license: licenseFee !== undefined ? num(licenseFee) : (subtotal * licensePct) / 100, // rounded once, on the order total
    }
  })
}

export function priceOrder(o: PricedOrder): PriceBreakdown {
  const services = servicePrices(o)
  const sum = (f: (s: ServicePrice) => number) => cents(services.reduce((n, s) => n + f(s), 0))
  const net = sum((s) => s.subtotal)
  const commercial = sum((s) => s.license)
  const pcts = new Set(services.filter((s) => s.licensePct > 0).map((s) => s.licensePct))
  const privacy = o.privacy.option === 'nda' ? cents(o.pricingRules.ndaFee) : 0
  const rushPct = rushPctFor(o.rush, o.pricingRules)
  const rush = cents(((net + commercial) * rushPct) / 100)
  const computed = cents(net + commercial + privacy + rush)
  const overridden = typeof o.priceOverride === 'number' && Number.isFinite(o.priceOverride)
  return {
    base: sum((s) => s.assets),
    discount: sum((s) => s.discount),
    addons: sum((s) => s.addons),
    packages: sum((s) => s.packages),
    commercial,
    commercialPct: pcts.size > 1 ? undefined : ([...pcts][0] ?? 0),
    privacy,
    rush,
    rushPct,
    computed,
    total: overridden ? cents(o.priceOverride as number) : computed,
    overridden,
    services: services.map((s) => ({ ...s, license: cents(s.license) })),
  }
}

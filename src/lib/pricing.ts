/**
 * Order pricing. Documented rule (agreed with the artist, 2026-12-19):
 *
 *   base        = Σ cart line prices (each line's snapshot `unitPrice`)
 *   commercial  = base × commercialPct            (only if Commercial Merchandising is on)
 *   privacy     = ndaFee                           (fixed, only if "NDA Required")
 *   rush        = (base + commercial) × rushPct    (Less than 1 week / 1–3 days)
 *   total       = base + commercial + privacy + rush
 *
 * Rush applies to base + commercial, never to the fixed privacy fee, and no
 * surcharge is applied to itself. A manual final price (`priceOverride`) replaces
 * the total but the breakdown is kept for transparency.
 * Example: base 100, commercial +100%, NDA 100, rush +50% → 100+100+100+100 = 400.
 */
import { locale } from '@/i18n'
import type { Order, PricingRules, RushLevel } from '@/db/types'

export interface PriceBreakdown {
  base: number
  commercial: number
  commercialPct: number
  privacy: number
  rush: number
  rushPct: number
  /** Total from the rules. */
  computed: number
  /** Final price: manual override when set, else `computed`. */
  total: number
  overridden: boolean
}

export type PricedOrder = Pick<Order, 'items' | 'commercial' | 'privacy' | 'rush' | 'pricingRules' | 'priceOverride'>

const cents = (n: number) => Math.round(n * 100) / 100

export function rushPctFor(rush: RushLevel, rules: PricingRules): number {
  return rush === 'week' ? rules.rushPct.week : rush === 'express' ? rules.rushPct.express : 0
}

export function priceOrder(o: PricedOrder): PriceBreakdown {
  const rules = o.pricingRules
  const base = cents(o.items.reduce((sum, i) => sum + (Number.isFinite(i.unitPrice) ? i.unitPrice : 0), 0))
  const commercialPct = o.commercial ? rules.commercialPct : 0
  const commercial = cents((base * commercialPct) / 100)
  const privacy = o.privacy.option === 'nda' ? cents(rules.ndaFee) : 0
  const rushPct = rushPctFor(o.rush, rules)
  const rush = cents(((base + commercial) * rushPct) / 100)
  const computed = cents(base + commercial + privacy + rush)
  const overridden = typeof o.priceOverride === 'number' && Number.isFinite(o.priceOverride)
  return {
    base,
    commercial,
    commercialPct,
    privacy,
    rush,
    rushPct,
    computed,
    total: overridden ? cents(o.priceOverride as number) : computed,
    overridden,
  }
}

export const formatEUR = (n: number | undefined) =>
  n === undefined ? '—' : new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR' }).format(n)

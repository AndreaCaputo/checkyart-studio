/**
 * What a visitor asks for on the public site: choices, estimate and the text to send.
 * Pure. The estimate goes through the studio's own `priceOrder`, so both always agree.
 */
import type { LicenseKey, UUID } from '@/db/types'
import { priceOrder, type PriceBreakdown, type PricedOrder } from './priceOrder'
import { addonPrice } from './serviceOptions'
import type { ShowcaseService } from './showcase'

export interface PickedCustom {
  id: UUID
  text: string
  colors: string[]
}
/** One requested design; the same one can be asked twice with different choices. */
export interface Pick {
  key: string
  /** Missing on services that show no designs. */
  designId?: UUID
  addons: UUID[]
  customs: PickedCustom[]
}
export interface RequestDraft {
  picks: Pick[]
  addons: UUID[]
  /** Optional deliverables; the included ones are always there. */
  packages: UUID[]
  license: LicenseKey
  name: string
  notes: string
}
type Group = ShowcaseService['addons'][number]
type Custom = ShowcaseService['customizables'][number]
export type { Group as AddonGroup, Custom as CustomChange }

/** Most lines in one request, and most colours where the artist set no limit. */
export const MAX_PICKS = 30
export const MAX_COLORS = 5

const newKey = (picks: Pick[]) => String(Math.max(0, ...picks.map((p) => Number(p.key) || 0)) + 1)
export const addPick = (d: RequestDraft, designId?: UUID): RequestDraft =>
  d.picks.length >= MAX_PICKS ? d : { ...d, picks: [...d.picks, { key: newKey(d.picks), designId, addons: [], customs: [] }] }

export function emptyDraft(s: ShowcaseService): RequestDraft {
  const d: RequestDraft = { picks: [], addons: [], packages: [], license: 'personal', name: '', notes: '' }
  return s.designs.length ? d : addPick(d)
}

/** Add-ons of one design, or of the whole service when `designId` is missing. */
export const addonGroups = (s: ShowcaseService, designId?: UUID): Group[] =>
  s.addons
    .map((g) => ({ ...g, options: g.options.filter((o) => (designId ? o.designIds.includes(designId) : !o.designIds.length)) }))
    .filter((g) => g.options.length > 0)
export const customsFor = (s: ShowcaseService, designId?: UUID): Custom[] =>
  s.customizables.filter((c) => !c.designIds.length || (!!designId && c.designIds.includes(designId)))

/**
 * The options of a service as its page shows them: under each design, except those that
 * go with every design (said once) and those charged once for the whole order.
 */
export function optionsByDesign(s: ShowcaseService) {
  const all = (ids: UUID[]) => s.designs.length > 1 && s.designs.every((d) => ids.includes(d.id))
  const only = (keep: (ids: UUID[]) => boolean) => s.addons.map((g) => ({ ...g, options: g.options.filter((o) => keep(o.designIds)) })).filter((g) => g.options.length > 0)
  return {
    designs: s.designs.map((design) => ({
      design,
      groups: only((ids) => ids.includes(design.id) && !all(ids)),
      customs: s.customizables.filter((c) => c.designIds.includes(design.id) && !all(c.designIds)),
    })),
    every: { groups: only(all), customs: s.customizables.filter((c) => !c.designIds.length || all(c.designIds)) },
    order: only((ids) => !ids.length),
  }
}

/** Tick or untick; a "choose one" group keeps only the last choice. */
export function toggleOption(list: UUID[], g: Group, id: UUID): UUID[] {
  if (list.includes(id)) return list.filter((x) => x !== id)
  return [...(g.choice === 'single' ? list.filter((x) => !g.options.some((o) => o.id === x)) : list), id]
}

/** A saved draft may be older than the page: whatever no longer exists is dropped. */
export function cleanDraft(s: ShowcaseService, saved: unknown): RequestDraft {
  const empty = emptyDraft(s)
  if (!saved || typeof saved !== 'object') return empty
  const d = saved as Partial<RequestDraft>
  const list = <T,>(x: T[] | undefined): T[] => (Array.isArray(x) ? x : [])
  const text = (x: unknown) => (typeof x === 'string' ? x : '')
  const keep = (ids: UUID[] | undefined, groups: Group[]) =>
    groups.flatMap((g) => {
      const mine = g.options.filter((o) => list(ids).includes(o.id)).map((o) => o.id)
      return g.choice === 'single' ? mine.slice(0, 1) : mine
    })
  const picks = list(d.picks)
    .filter((p) => (s.designs.length ? s.designs.some((x) => x.id === p?.designId) : p && !p.designId))
    .slice(0, MAX_PICKS)
    .map((p, i) => ({
      key: String(i + 1),
      designId: p.designId,
      addons: keep(p.addons, addonGroups(s, p.designId).filter(() => !!p.designId)),
      customs: list(p.customs).flatMap((c) => {
        const own = customsFor(s, p.designId).find((x) => x.id === c?.id)
        return own ? [{ id: own.id, text: text(c.text), colors: list(c.colors).filter((x) => /^#[0-9a-f]{6}$/i.test(x)).slice(0, own.maxColors ?? MAX_COLORS) }] : []
      }),
    }))
  return {
    picks: picks.length ? picks : empty.picks,
    addons: keep(d.addons, addonGroups(s)),
    packages: s.packages.filter((p) => !p.included && list(d.packages).includes(p.id)).map((p) => p.id),
    license: s.licenses.some((l) => l.key === d.license) ? d.license! : 'personal',
    name: text(d.name),
    notes: text(d.notes),
  }
}

const designOf = (s: ShowcaseService, p: Pick) => s.designs.find((x) => x.id === p.designId)
const optionsOf = (s: ShowcaseService, ids: UUID[]) => s.addons.flatMap((g) => g.options).filter((o) => ids.includes(o.id))
const packagesOf = (s: ShowcaseService, d: RequestDraft) => s.packages.filter((p) => p.included || d.packages.includes(p.id))

/** The price as the studio would work it out; undefined when some price is not published. */
export function estimate(s: ShowcaseService, d: RequestDraft): PriceBreakdown | undefined {
  const prices = d.picks.map((p) => designOf(s, p)?.price ?? s.price)
  if (!prices.length || prices.some((p) => p === undefined)) return undefined
  const chosen = (ids: UUID[], base: number) => optionsOf(s, ids).map((o) => ({ groupId: '', optionId: o.id, name: o.name, price: addonPrice(o, base), qty: 1 }))
  const license = s.licenses.find((l) => l.key === d.license) ?? { key: 'personal' as const, pct: 0 }
  const order: PricedOrder = {
    items: d.picks.map((p, i) => ({
      id: p.key, code: '', name: '', notes: '', serviceId: s.id, serviceName: s.name, assetType: s.assetType, kind: 'custom', unitPrice: prices[i]!, addons: chosen(p.addons, prices[i]!),
    })),
    commercial: false,
    privacy: { option: 'public', notes: '' },
    rush: 'standard',
    pricingRules: { commercialPct: 0, ndaFee: 0, rushPct: { week: 0, express: 0 } },
    serviceSelections: [{
      serviceId: s.id,
      license: { key: license.key, pct: license.pct, fee: license.fee },
      discounts: s.discounts.map((x, i) => ({ id: String(i), ...x })),
      addons: chosen(d.addons, s.price ?? 0),
      packages: packagesOf(s, d).map((p) => ({ packageId: p.id, name: p.name, price: p.price, files: [] })),
    }],
  }
  return priceOrder(order)
}

/** Words of the request, given by the site in the visitor's language. */
export interface RequestWords {
  hello: string
  service: string
  designs: string
  addons: string
  packages: string
  license: string
  licenseName: string
  estimate: string
  notes: string
  from: string
  /** Used for a line with no design. */
  item: string
  /** Only when the terms were accepted. */
  terms?: string
}
export function requestText(s: ShowcaseService, d: RequestDraft, w: RequestWords, total: string): string {
  const customs = (p: Pick) =>
    p.customs.map((c) => {
      const details = [c.text.trim(), c.colors.join(' ')].filter(Boolean).join(' ')
      const name = s.customizables.find((x) => x.id === c.id)?.name ?? ''
      return details ? `${name}: ${details}` : name
    })
  const lines = d.picks.map((p) => {
    const details = [...optionsOf(s, p.addons).map((o) => o.name), ...customs(p)]
    return [`• ${designOf(s, p)?.name ?? w.item}`, ...details.map((x) => `   - ${x}`)].join('\n')
  })
  const names = (list: { name: string }[]) => list.map((x) => x.name).join(', ')
  const addons = optionsOf(s, d.addons)
  const packages = packagesOf(s, d)
  return [
    w.hello,
    `${w.service}: ${s.name}`,
    `${w.designs} (${d.picks.length}):\n${lines.join('\n')}`,
    [
      addons.length > 0 && `${w.addons}: ${names(addons)}`,
      packages.length > 0 && `${w.packages}: ${names(packages)}`,
      `${w.license}: ${w.licenseName}`,
      `${w.estimate}: ${total}`,
    ].filter(Boolean).join('\n'),
    d.notes.trim() && `${w.notes}:\n${d.notes.trim()}`,
    d.name.trim() && `${w.from}: ${d.name.trim()}`,
    w.terms,
  ].filter(Boolean).join('\n\n')
}

/** Some mail apps cut or refuse longer addresses. */
export const MAX_MAILTO = 1800
export const mailto = (to: string, subject: string, body: string) =>
  `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`

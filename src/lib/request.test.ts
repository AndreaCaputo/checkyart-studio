import { describe, expect, it } from 'vitest'
import type { Order, OrderItem, Service } from '@/db/types'
import { priceOrder } from './priceOrder'
import { addonGroups, addPick, cleanDraft, customsFor, emptyDraft, estimate, mailto, optionsByDesign, requestText, toggleOption, type RequestDraft } from './request'
import { addonsForAsset, addonsForService, chooseAddon, licensesOf, newSelection } from './serviceOptions'
import { buildShowcase, type ShowcaseSource } from './showcase'

const base = { schemaVersion: 7, createdAt: '', updatedAt: '' }
const service = {
  ...base, id: 's', code: '', categoryId: 'c', name: 'Summer & co', description: '', price: 10, assetType: 'emote', prefix: '', catalogItemIds: ['a', 'b'], status: 'open', sortOrder: 0,
  addonGroups: [
    { id: 'g1', title: 'One', subtitle: '', choice: 'single', options: [
      { id: 'hat', name: 'Hat', subtitle: '', price: 4, assetIds: ['a', 'b'] },
      { id: 'half', name: 'Half', subtitle: '', price: 0, pct: 33, assetIds: ['a'] },
    ] },
    { id: 'g2', title: 'All', subtitle: '', choice: 'multiple', options: [{ id: 'fast', name: 'Fast', subtitle: '', price: 0, pct: 50, assetIds: [] }] },
  ],
  customizables: [{ id: 'c1', name: 'Hat color', note: '', maxColors: 2, assetIds: ['a'] }, { id: 'c2', name: 'Pose', note: '', assetIds: [] }],
  packages: [{ id: 'in', name: 'Badges', description: '', price: 2, included: true, files: [] }, { id: 'opt', name: 'Source file', description: '', price: 7.5, included: false, files: [] }],
  licenses: [{ key: 'personal', enabled: true, pct: 0 }, { key: 'content', enabled: true, pct: 0, fee: 30 }, { key: 'merch', enabled: true, pct: 100 }],
} as unknown as Service
const publish = (x: Partial<Service> = {}, priceB: number | undefined = 12.35) =>
  buildShowcase({
    profile: { name: 'Art', timezone: '', bio: '', links: [], studioStatus: 'open' }, works: [], services: [{ ...service, ...x }], categories: [],
    items: [{ ...base, id: 'a', name: 'Eating', status: 'active', imageFileId: 'fa' }, { ...base, id: 'b', name: 'Beach', status: 'active', imageFileId: 'fb', price: priceB }],
    rules: { commercialPct: 100, ndaFee: 100, rushPct: { week: 50, express: 100 } }, free: new Map(), serviceIds: ['s'], watermark: { text: 'x', strength: 'medium' },
  } as unknown as ShowcaseSource).data.services[0]

/** The same request entered by the artist in a commission, with the studio's own functions. */
function inStudio(s: Service, d: RequestDraft) {
  const price = (id?: string) => (id === 'b' ? 12.35 : s.price!)
  const pick = (groups: ReturnType<typeof addonsForAsset>, ids: string[], unit: number) => groups.flatMap((g) => g.options.filter((o) => ids.includes(o.id)).map((o) => chooseAddon(g, o, unit)))
  const sel = newSelection(s)
  const l = licensesOf(s).find((x) => x.key === d.license)!
  return priceOrder({
    items: d.picks.map((p) => ({ id: p.key, serviceId: 's', serviceName: '', unitPrice: price(p.designId), addons: pick(addonsForAsset(s, p.designId), p.addons, price(p.designId)) }) as OrderItem),
    serviceSelections: [{ ...sel, license: { key: l.key, pct: l.pct, fee: l.fee }, addons: pick(addonsForService(s), d.addons, s.price!), packages: [...sel.packages, ...s.packages!.filter((p) => d.packages.includes(p.id)).map((p) => ({ packageId: p.id, name: p.name, price: p.price, files: [] }))] }],
    commercial: false, privacy: { option: 'public', notes: '' }, rush: 'standard', pricingRules: { commercialPct: 100, ndaFee: 100, rushPct: { week: 50, express: 100 } },
  } as unknown as Order)
}
const draft: RequestDraft = {
  picks: [{ key: '1', designId: 'a', addons: ['half'], customs: [{ id: 'c1', text: 'rosso & blu', colors: ['#ff0000', '#0000ff'] }] }, { key: '2', designId: 'b', addons: ['hat'], customs: [] }, { key: '3', designId: 'a', addons: [], customs: [] }],
  addons: ['fast'], packages: ['opt'], license: 'personal', name: 'Zoë', notes: 'Perché no?\nEntro il 5 + grazie #1',
}

describe('request on the public site', () => {
  it('estimates what the studio would charge', () => {
    for (const discount of [undefined, { id: 'd', minQty: 3, type: 'pct' as const, value: 15 }, { id: 'd', minQty: 2, type: 'amount' as const, value: 5 }])
      for (const license of ['personal', 'content', 'merch'] as const) {
        const own = { ...service, quantityDiscounts: discount && [discount] }
        const d = { ...draft, license }
        expect(estimate(publish(own), d)).toEqual({ ...inStudio(own, d), services: [expect.objectContaining({ count: 3 })] })
        expect(estimate(publish(own), d)!.total).toBeGreaterThan(40)
      }
  })
  it('publishes the price of a design only when it is its own, and never guesses a missing one', () => {
    expect(publish().designs.map((d) => d.price)).toEqual([undefined, 12.35])
    expect(publish({}, 10).designs[1].price).toBeUndefined()
    const none = publish({ price: undefined })
    expect(estimate(none, draft)).toBeUndefined()
    expect(estimate(none, { ...draft, picks: [draft.picks[1]] })?.base).toBe(12.35)
    expect(estimate(publish(), emptyDraft(publish()))).toBeUndefined()
  })
  it('offers each option where it belongs and honours "choose one"', () => {
    const s = publish()
    const ids = (d?: string) => addonGroups(s, d).flatMap((g) => g.options.map((o) => o.id))
    expect([ids('a'), ids('b'), ids()]).toEqual([['hat', 'half'], ['hat'], ['fast']])
    expect([customsFor(s, 'b'), customsFor(s)].map((l) => l.map((c) => c.id))).toEqual([['c2'], ['c2']])
    const [g] = addonGroups(s, 'a')
    expect(toggleOption(['hat', 'x'], g, 'half')).toEqual(['x', 'half'])
    expect(toggleOption(['hat'], g, 'hat')).toEqual([])
  })
  it('shows every option on the service page, each in one place', () => {
    const s = publish()
    const ids = (g: ReturnType<typeof addonGroups>) => g.flatMap((x) => x.options.map((o) => o.id))
    const v = optionsByDesign(s)
    expect(v.designs.map((d) => [ids(d.groups), d.customs.map((c) => c.id)])).toEqual([[['half'], ['c1']], [[], []]])
    expect([ids(v.every.groups), v.every.customs.map((c) => c.id), ids(v.order)]).toEqual([['hat'], ['c2'], ['fast']])
    const bare = optionsByDesign(publish({ catalogItemIds: [] }))
    expect([bare.designs, ids(bare.order), bare.every.customs.map((c) => c.id)]).toEqual([[], ['fast'], ['c2']])
  })
  it('restores a saved draft, dropping what is gone', () => {
    const s = publish()
    expect(cleanDraft(s, JSON.parse(JSON.stringify(draft)))).toEqual(draft)
    const odd = { picks: [{ designId: 'gone' }, { designId: 'b', addons: ['half', 'hat'], customs: [{ id: 'c1' }, { id: 'c2', colors: ['red', '#00ff00'] }] }, null], addons: ['hat'], packages: ['in', 'x'], license: 'x' }
    expect(cleanDraft(s, odd)).toEqual({ picks: [{ key: '1', designId: 'b', addons: ['hat'], customs: [{ id: 'c2', text: '', colors: ['#00ff00'] }] }], addons: [], packages: [], license: 'personal', name: '', notes: '' })
    for (const bad of [null, 3, 'x', [], { picks: 'x' }]) expect(cleanDraft(s, bad)).toEqual(emptyDraft(s))
  })
  it('asks at least one piece when a service has no designs', () => {
    const s = publish({ catalogItemIds: [] })
    const d = emptyDraft(s)
    expect(d.picks).toHaveLength(1)
    expect(estimate(s, addPick(d))?.base).toBe(20)
  })
  it('writes everything in the email and keeps every character', () => {
    const words = { hello: 'Ciao!', service: 'Servizio', designs: 'Design', addons: 'Extra', packages: 'Ricevo', license: 'Uso', licenseName: 'Personale', estimate: 'Stima', notes: 'Note', from: 'Nome', item: 'Pezzo' }
    const body = requestText(publish(), draft, words, '50 €')
    expect(body).toBe('Ciao!\n\nServizio: Summer & co\n\nDesign (3):\n• Eating\n   - Half\n   - Hat color: rosso & blu #ff0000 #0000ff\n• Beach\n   - Hat\n• Eating\n\nExtra: Fast\nRicevo: Badges, Source file\nUso: Personale\nStima: 50 €\n\nNote:\nPerché no?\nEntro il 5 + grazie #1\n\nNome: Zoë')
    expect(requestText(publish(), draft, { ...words, terms: 'Accetto' }, '50 €')).toBe(`${body}\n\nAccetto`)
    const url = new URL(mailto('a@b.it', 'Oggetto & co', body))
    expect([url.pathname, url.hash]).toEqual(['a@b.it', ''])
    const [, subject, text] = /^\?subject=(.*)&body=(.*)$/.exec(url.search)!
    expect(decodeURIComponent(subject)).toBe('Oggetto & co')
    expect(decodeURIComponent(text).replace(/\r\n/g, '\n')).toBe(body)
  })
})

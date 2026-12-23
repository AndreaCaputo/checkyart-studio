import { afterEach, describe, expect, it } from 'vitest'
import type { Order } from '@/db/types'
import { setLang } from '@/i18n'
import { buildMessage, suggestedMessage } from './messages'

afterEach(() => setLang('it'))

const item = (id: string, name: string, over = {}) => ({ id, catalogItemId: name, code: '', name, notes: 'SEGRETO', serviceName: 'S', assetType: 'emote', kind: 'ych', unitPrice: 10, ...over })
const order = (over: Partial<Order> = {}) =>
  ({
    code: 'ORD-0001', status: 'pending', rush: 'standard', notes: 'SEGRETO', platforms: ['twitch'], totalPrice: 64, payments: [{ id: 'p', amount: 20, date: '2026-12-01', note: 'SEGRETO' }],
    items: [item('1', 'Eating'), item('2', 'Eating'), item('3', 'Hat', { addons: [{ groupId: 'g', optionId: 'o', name: 'Hat change', price: 4, qty: 1 }] })],
    serviceSelections: [{ serviceId: 's', license: { key: 'personal', pct: 0 }, discounts: [], addons: [], packages: [{ packageId: 'k', name: 'FREE Badges', price: 0, files: [] }], revisionsIncluded: 2 }],
    deadline: { date: '2027-01-05', tz: 'Europe/Rome' }, revisions: [], ...over,
  }) as unknown as Order

describe('client messages', () => {
  it('recap: items, choices, money and no internal notes', () => {
    const m = buildMessage('recap', order(), 'Mochi', 'it')
    expect(m).toContain('• Eating ×2\n• Hat (Hat change)')
    for (const s of ['Ciao Mochi', 'FREE Badges', '5 gennaio 2027', 'Revisioni incluse: 2', '64,00', '20,00', '44,00']) expect(m).toContain(s)
    expect(m).not.toContain('SEGRETO')
  })

  it('keeps badge tiers apart, names the Rush surcharge, tolerates odd names', () => {
    const star = (id: string, tier: string) => item(id, 'Star | v2', { assetType: 'badge', tier })
    const m = buildMessage('recap', order({ rush: 'express', items: [star('1', '1 mese'), star('2', '3 mesi'), star('3', '3 mesi')] } as Partial<Order>), 'M', 'it')
    expect(m).toContain('• Star | v2 · 1 mese\n• Star | v2 · 3 mesi ×2')
    expect(m).toContain('Rush: ')
    expect(buildMessage('recap', order(), 'M', 'it')).not.toContain('Rush')
  })

  it('revisions: left, used up, or none included', () => {
    const draft = (n: number, used: number) =>
      buildMessage('draft', order({ revisionsIncluded: n, revisions: Array.from({ length: used }, (_, i) => ({ id: String(i), at: '2026-12-01', note: '' })) }), 'M', 'it')
    expect(draft(2, 1)).toContain('Revisioni rimaste: 1 di 2')
    expect(draft(2, 2)).toContain('sono finite')
    expect(draft(0, 0)).not.toMatch(/revision/i)
  })

  it('is written in the chosen language whatever the UI language is', () => {
    const it = buildMessage('recap', order(), 'Mochi', 'it')
    const en = buildMessage('recap', order(), 'Mochi', 'en')
    setLang('en')
    expect(buildMessage('recap', order(), 'Mochi', 'it')).toBe(it)
    expect(buildMessage('recap', order(), 'Mochi', 'en')).toBe(en)
    expect(en).toContain('Hi Mochi')
    expect(en).toContain('5 January 2027')
    expect(en).toContain('€44.00')
    expect(en).not.toMatch(/commissione|Totale|gennaio/)
  })

  it('suggests what is needed and never asks a paid client for money', () => {
    expect(suggestedMessage(order())).toBe('recap')
    expect(suggestedMessage(order({ status: 'in_progress' }))).toBe('draft')
    expect(suggestedMessage(order({ status: 'completed' }))).toBe('payment')
    const paid = order({ status: 'completed', payments: [{ id: 'p', amount: 64, date: '2026-12-01', note: '' }] })
    expect(suggestedMessage(paid)).toBe('delivery')
    expect(buildMessage('delivery', paid, 'M', 'en')).not.toContain('Left to pay')
    // Finished before payments existed: unknown, so no request.
    expect(suggestedMessage(order({ status: 'delivered', payments: undefined }))).toBe('delivery')
  })
})

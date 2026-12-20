import { describe, expect, it } from 'vitest'
import { flattenGroups, normalize, scoreField, searchAll, type SearchInput } from './search'

const input: SearchInput = {
  clients: [
    { id: 'c1', code: 'CLT-001', name: 'Luna Bianchi', discord: 'lunab' },
    { id: 'c2', code: 'CLT-002', name: 'Marco', discord: 'kitsune_marco' },
  ],
  orders: [
    { id: 'o1', code: 'ORD-0001', clientId: 'c1', items: [{ serviceName: 'Emote YCH' }] },
    { id: 'o2', code: 'ORD-0002', clientId: 'c2', items: [] },
    { id: 'o3', code: 'ORD-0003', clientId: 'missing' },
  ],
  assets: [
    { id: 'a1', code: 'YSU-001', name: 'Cat wave', status: 'active' },
    { id: 'a2', code: 'YSU-002', name: 'Cat sleep', status: 'archived' },
    { id: 'a3', code: 'OLD-001', name: 'Fox old', status: 'archived' },
  ],
  services: [{ id: 's1', code: 'SRV-001', name: 'YCH Sub Badges', prefix: 'YSU' }],
}

describe('normalize / scoreField', () => {
  it('strips accents and case', () => {
    expect(normalize('  Città ')).toBe('citta')
  })
  it('ranks exact > prefix > substring', () => {
    expect(scoreField('luna', 'luna')).toBe(3)
    expect(scoreField('Luna Bianchi', 'luna')).toBe(2)
    expect(scoreField('Luna Bianchi', 'bian')).toBe(1)
    expect(scoreField('Luna', 'zzz')).toBe(0)
    expect(scoreField(undefined, 'a')).toBe(0)
  })
})

describe('searchAll', () => {
  it('returns nothing for an empty query', () => {
    expect(searchAll('   ', input)).toEqual([])
  })

  it('finds orders by code and by client name, with hrefs', () => {
    const byCode = searchAll('ord-0002', input)
    expect(byCode[0].key).toBe('orders')
    expect(byCode[0].results[0]).toMatchObject({ title: 'ORD-0002', href: '/commissions/o2' })

    const byClient = searchAll('luna', input)
    const orders = byClient.find((g) => g.key === 'orders')!
    expect(orders.results.map((r) => r.id)).toEqual(['o1'])
    expect(orders.results[0].subtitle).toContain('Emote YCH')
    const clients = byClient.find((g) => g.key === 'clients')!
    expect(clients.results[0].href).toBe('/clients/c1')
  })

  it('matches clients by discord and code', () => {
    expect(searchAll('kitsune', input).find((g) => g.key === 'clients')!.results[0].id).toBe('c2')
    expect(searchAll('CLT-001', input).find((g) => g.key === 'clients')!.results[0].id).toBe('c1')
  })

  it('skips archived assets when an active one matches', () => {
    const assets = searchAll('cat', input).find((g) => g.key === 'assets')!
    expect(assets.results.map((r) => r.id)).toEqual(['a1'])
    expect(assets.results[0].href).toBe('/catalog?asset=a1')
  })

  it('falls back to archived assets when nothing active matches', () => {
    const assets = searchAll('fox', input).find((g) => g.key === 'assets')!
    expect(assets.results.map((r) => r.id)).toEqual(['a3'])
  })

  it('finds services by prefix and name', () => {
    const g = searchAll('ysu', input).find((g) => g.key === 'services')!
    expect(g.results[0]).toMatchObject({ id: 's1', href: '/catalog/services/s1' })
    expect(searchAll('badges', input).find((g) => g.key === 'services')).toBeTruthy()
  })

  it('keeps group order and limits results per group', () => {
    const many: SearchInput = {
      clients: Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, code: `CLT-00${i}`, name: `Anna ${i}` })),
    }
    const groups = searchAll('anna', many)
    expect(groups).toHaveLength(1)
    expect(groups[0].results).toHaveLength(5)
    expect(groups[0].label).toBe('Clienti')
    const mixed = searchAll('o', input).map((g) => g.key)
    expect(mixed).toEqual([...mixed].sort((a, b) => ['orders', 'clients', 'assets', 'services'].indexOf(a) - ['orders', 'clients', 'assets', 'services'].indexOf(b)))
  })

  it('handles orders with unknown clients and flattens in order', () => {
    const groups = searchAll('ord-0003', input)
    expect(groups[0].results[0].subtitle).toBe('Cliente sconosciuto')
    expect(flattenGroups(searchAll('ysu', input)).map((r) => r.id)).toEqual(['a1', 's1'])
  })
})

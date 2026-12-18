import { describe, expect, it } from 'vitest'
import type { Client } from '@/db/types'
import { filterClients, matchesQuery, orderStats, toClientData, validateClient, initials } from './clientLogic'

const mk = (o: Partial<Client>): Client => ({
  id: o.id ?? 'x', code: 'CLT-001', username: 'u', displayName: 'D', platform: 'VGen', notes: '',
  archived: false, schemaVersion: 1, createdAt: '', updatedAt: '', ...o,
})
const vals = { username: 'a', displayName: 'A', platform: 'VGen', email: '', discord: '', notes: '' }

describe('validateClient', () => {
  it('requires username and display name', () => {
    expect(validateClient({ ...vals, username: ' ', displayName: '' })).toEqual({
      username: expect.any(String), displayName: expect.any(String),
    })
  })
  it('checks email only when present', () => {
    expect(validateClient(vals)).toEqual({})
    expect(validateClient({ ...vals, email: 'bad' }).email).toBeDefined()
    expect(validateClient({ ...vals, email: 'a@b.it' })).toEqual({})
  })
})

describe('toClientData', () => {
  it('trims, strips @ and empties optionals', () => {
    const d = toClientData({ ...vals, username: ' @luna ', platform: ' ' })
    expect(d.username).toBe('luna')
    expect(d.platform).toBe('VGen')
    expect(d.email).toBeUndefined()
  })
})

describe('search/filter', () => {
  const list = [
    mk({ id: '1', username: 'luna', displayName: 'Luna Rossi', discord: 'moon#1', email: 'l@x.it' }),
    mk({ id: '2', username: 'bob', displayName: 'Anna', code: 'CLT-002', archived: true }),
  ]
  it('matches across fields', () => {
    expect(matchesQuery(list[0], '@LUN')).toBe(true)
    expect(matchesQuery(list[0], 'moon')).toBe(true)
    expect(matchesQuery(list[0], 'l@x')).toBe(true)
    expect(matchesQuery(list[1], 'clt-002')).toBe(true)
    expect(matchesQuery(list[1], 'zzz')).toBe(false)
  })
  it('filters by archive state', () => {
    expect(filterClients(list, '', 'active').map((c) => c.id)).toEqual(['1'])
    expect(filterClients(list, '', 'archived').map((c) => c.id)).toEqual(['2'])
  })
})

describe('orderStats', () => {
  it('counts and finds last date', () => {
    const m = orderStats([
      { clientId: 'a', createdAt: '2026-01-01' }, { clientId: 'a', createdAt: '2026-03-01' }, { clientId: 'b', createdAt: '2026-02-01' },
    ])
    expect(m.get('a')).toEqual({ count: 2, last: '2026-03-01' })
    expect(m.get('b')?.count).toBe(1)
  })
})

describe('initials', () => {
  it('works', () => {
    expect(initials('Luna Rossi')).toBe('LR')
    expect(initials('')).toBe('?')
  })
})

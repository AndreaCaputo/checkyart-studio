import { describe, expect, it } from 'vitest'
import type { Client } from '@/db/types'
import {
  clientLinkList, clientPalettes, detectLinkKind, filterClients, initials, linkLabel, matchesQuery, normalizePlatformUrl,
  normalizeUrl, orderStats, toClientData, validateClient, type ClientFormValues,
} from './clientLogic'

const mk = (o: Partial<Client>): Client => ({
  id: o.id ?? 'x', code: 'CLT-001', name: 'N', links: { other: [] }, notes: '',
  archived: false, schemaVersion: 1, createdAt: '', updatedAt: '', ...o,
})
const vals: ClientFormValues = { name: 'a', vgen: '', twitch: '', instagram: '', other: [], discord: '', email: '', notes: '' }

describe('normalizeUrl', () => {
  it('adds https and trims trailing slash', () => {
    expect(normalizeUrl(' vgen.co/luna/ ')).toBe('https://vgen.co/luna')
    expect(normalizeUrl('https://www.twitch.tv/Luna')).toBe('https://www.twitch.tv/Luna')
    expect(normalizeUrl('')).toBe('')
  })
  it('rejects garbage', () => {
    expect(normalizeUrl('not a url')).toBeNull()
    expect(normalizeUrl('luna')).toBeNull()
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('ftp://x.com/a')).toBeNull()
  })
})

describe('normalizePlatformUrl', () => {
  it('expands bare handles', () => {
    expect(normalizePlatformUrl('vgen', '@luna')).toBe('https://vgen.co/luna')
    expect(normalizePlatformUrl('twitch', 'luna')).toBe('https://twitch.tv/luna')
    expect(normalizePlatformUrl('instagram', 'instagram.com/luna')).toBe('https://instagram.com/luna')
    expect(normalizePlatformUrl('vgen', '')).toBe('')
    expect(normalizePlatformUrl('vgen', 'a b')).toBeNull()
  })
})

describe('detectLinkKind / linkLabel', () => {
  it('recognises platforms', () => {
    expect(detectLinkKind('vgen.co/luna')).toBe('vgen')
    expect(detectLinkKind('https://www.twitch.tv/luna')).toBe('twitch')
    expect(detectLinkKind('https://twitter.com/luna')).toBe('x')
    expect(detectLinkKind('https://x.com/luna')).toBe('x')
    expect(detectLinkKind('https://youtu.be/abc')).toBe('youtube')
    expect(detectLinkKind('https://www.tiktok.com/@luna')).toBe('tiktok')
    expect(detectLinkKind('https://bsky.app/profile/luna.bsky.social')).toBe('bluesky')
    expect(detectLinkKind('https://example.org/me')).toBe('other')
    expect(detectLinkKind('???')).toBe('other')
  })
  it('extracts handles', () => {
    expect(linkLabel('https://vgen.co/luna')).toBe('@luna')
    expect(linkLabel('https://www.tiktok.com/@luna')).toBe('@luna')
    expect(linkLabel('https://bsky.app/profile/luna.bsky.social')).toBe('@luna.bsky.social')
    expect(linkLabel('https://youtube.com/@luna')).toBe('@luna')
    expect(linkLabel('https://example.org/me')).toBe('example.org/me')
    expect(linkLabel('https://example.org')).toBe('example.org')
  })
})

describe('clientLinkList', () => {
  it('orders main links first', () => {
    const l = clientLinkList({ other: ['https://x.com/a'], instagram: 'https://instagram.com/i', vgen: 'https://vgen.co/v' })
    expect(l.map((x) => x.kind)).toEqual(['vgen', 'instagram', 'x'])
    expect(clientLinkList(undefined)).toEqual([])
  })
})

describe('validateClient', () => {
  it('requires name', () => {
    expect(validateClient({ ...vals, name: ' ' }).name).toBeDefined()
    expect(validateClient(vals)).toEqual({})
  })
  it('flags bad links by index and bad email', () => {
    const e = validateClient({ ...vals, other: ['x.com/a', 'bad link'], vgen: 'a b', email: 'bad' })
    expect(e.other).toEqual({ 1: expect.any(String) })
    expect(e.vgen).toBeDefined()
    expect(e.email).toBeDefined()
  })
})

describe('toClientData', () => {
  it('normalises and dedupes', () => {
    const d = toClientData({
      ...vals, name: ' Luna ', vgen: '@luna', discord: '@moon', other: ['x.com/a', 'https://x.com/a/', ''],
    })
    expect(d.name).toBe('Luna')
    expect(d.links).toEqual({ vgen: 'https://vgen.co/luna', other: ['https://x.com/a'] })
    expect(d.discord).toBe('moon')
    expect(d.email).toBeUndefined()
  })
})

describe('search/filter', () => {
  const list = [
    mk({ id: '1', name: 'Luna Rossi', discord: 'moon', email: 'l@x.it', links: { vgen: 'https://vgen.co/lunar', other: ['https://bsky.app/profile/lu.bsky.social'] } }),
    mk({ id: '2', name: 'Anna', code: 'CLT-002', archived: true }),
  ]
  it('matches across fields', () => {
    expect(matchesQuery(list[0], '@LUN')).toBe(true)
    expect(matchesQuery(list[0], 'moon')).toBe(true)
    expect(matchesQuery(list[0], 'lunar')).toBe(true)
    expect(matchesQuery(list[0], 'bsky')).toBe(true)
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

describe('clientPalettes', () => {
  const col = (hex: string) => ({ id: hex, hex, name: '', notes: '' })
  it('takes the newest commission with colors, then the saved palette', () => {
    const m = clientPalettes(
      [
        { clientId: 'a', createdAt: '2026-01-01', palette: [col('#111111')] },
        { clientId: 'a', createdAt: '2026-02-01', palette: [col('#AAAAAA'), col('#aaaaaa'), col('#BBBBBB')] },
        { clientId: 'a', createdAt: '2026-03-01', palette: [] },
        { clientId: 'b', createdAt: '2026-03-01', palette: [] },
      ],
      [
        { clientId: 'a', createdAt: '2026-09-01', colors: [col('#222222')] },
        { clientId: 'b', createdAt: '2026-01-01', colors: [col('#333333')] },
        { createdAt: '2026-01-01', colors: [col('#444444')] },
      ],
    )
    expect(m.get('a')?.map((c) => c.hex)).toEqual(['#AAAAAA', '#BBBBBB'])
    expect(m.get('b')?.map((c) => c.hex)).toEqual(['#333333'])
    expect(m.size).toBe(2)
  })
})

describe('initials', () => {
  it('works', () => {
    expect(initials('Luna Rossi')).toBe('LR')
    expect(initials('@luna')).toBe('L')
    expect(initials('')).toBe('?')
  })
})

describe('platform handles with dots', () => {
  it('treats a dotted single token as a handle in a platform field', () => {
    expect(normalizePlatformUrl('instagram', 'lunavt.art')).toBe('https://instagram.com/lunavt.art')
    expect(normalizePlatformUrl('instagram', '@luna.vt')).toBe('https://instagram.com/luna.vt')
    expect(normalizePlatformUrl('twitch', 'twitch.tv/luna')).toBe('https://twitch.tv/luna')
    expect(normalizePlatformUrl('vgen', 'https://vgen.co/luna')).toBe('https://vgen.co/luna')
  })
})

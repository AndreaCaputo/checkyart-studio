import { describe, expect, it } from 'vitest'
import { onlineVersion, versionOf } from './version'

const page = (js: string, css = 'b') => `<script src="./assets/vetrina-${js}.js"></script><link href="./assets/vetrina-${css}.css">`
const net = (updatedAt: unknown, html: string, status = 200) =>
  (async (url: string) => new Response(url === './' ? html : JSON.stringify({ updatedAt }), { status })) as unknown as typeof fetch

describe('news on the public site', () => {
  it('notices new data, new code and new styles, and nothing else', async () => {
    const mine = versionOf('d1', `<meta charset="UTF-8">${page('a')}`)
    expect(await onlineVersion(net('d1', page('a')))).toBe(mine)
    for (const other of [net('d2', page('a')), net('d1', page('z')), net('d1', page('a', 'z'))]) expect(await onlineVersion(other)).not.toBe(mine)
  })
  it('says nothing when the site cannot be read', async () => {
    expect(await onlineVersion(net('d1', page('a'), 503))).toBeUndefined()
    expect(await onlineVersion(net(undefined, page('a')))).toBeUndefined()
    expect(await onlineVersion((async () => Promise.reject(new Error('offline'))) as unknown as typeof fetch)).toBeUndefined()
  })
})

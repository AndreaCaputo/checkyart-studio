import { describe, expect, it } from 'vitest'
import { DEFAULT_PRICING_RULES, type CatalogItem, type PortfolioWork, type Service, type ServiceCategory } from '@/db/types'
import { DATA_FILE, MARKER, parseRepo, publishToGithub, checkTarget, type PublishInput } from './githubPublish'
import { buildShowcase, contactEmails, contentKey, isPlain, publicStatus, splitEmails, type ShowcaseSource } from './showcase'

const base = { schemaVersion: 7, createdAt: 'SECRET', updatedAt: 'SECRET' }
const item = (id: string, x: Partial<CatalogItem> = {}): CatalogItem => ({ ...base, id, code: 'SECRET', assetType: 'emote', name: id, description: 'SECRET', notes: 'SECRET', tags: ['SECRET'], status: 'active', imageFileId: `f-${id}`, ...x })
const service = (id: string, x: Partial<Service> = {}): Service => ({
  ...base, id, code: 'SECRET', categoryId: 'c', name: id, description: 'd', price: 10, assetType: 'emote', prefix: 'SECRET', catalogItemIds: ['a', 'b', 'off'], coverFileId: 'cover', status: 'open', sortOrder: 0, ...x,
})
const work = (id: string, x: Partial<PortfolioWork> = {}): PortfolioWork => ({ ...base, id, title: id, description: '', tags: [], visible: true, sortOrder: 0, fileId: `big-${id}`, thumbFileId: `small-${id}`, ...x })
const source = (x: Partial<ShowcaseSource> = {}): ShowcaseSource => ({
  profile: { name: 'Art', timezone: 'SECRET', bio: 'bio', links: [{ label: 'x', url: 'https://x.y' }, { label: 'SECRET', url: 'javascript:SECRET' }], studioStatus: 'open' },
  works: [work('w1'), work('SECRET', { visible: false })],
  services: [
    service('s1', {
      slots: 2,
      addonGroups: [{ id: 'g', title: 'G', subtitle: '', choice: 'multiple', options: [
        { id: 'o1', name: 'all', subtitle: '', price: 1, assetIds: [] },
        { id: 'o2', name: 'only a', subtitle: '', price: 1, assetIds: ['a', 'off'] },
        { id: 'o3', name: 'SECRET', subtitle: '', price: 1, assetIds: ['off'] },
      ] }],
      packages: [{ id: 'p', name: 'P', description: '', price: 0, included: true, files: [{ id: 'SECRET', name: 'SECRET.zip', fileId: 'SECRET' }] }],
    }),
    service('SECRET-draft', { status: 'draft' }),
    service('SECRET-unchosen'),
  ],
  categories: [{ ...base, id: 'c', name: 'YCH', kind: 'ych', sortOrder: 0, archived: false } as ServiceCategory],
  items: [item('a'), item('b'), item('off', { name: 'SECRET', status: 'archived' })],
  rules: DEFAULT_PRICING_RULES,
  free: new Map([['s1', 1]]),
  serviceIds: ['s1', 'SECRET-draft'],
  watermark: { text: '© Art', strength: 'medium' },
  ...x,
})

describe('public data', () => {
  it('never carries private fields, hidden works, or services not chosen', () => {
    const { data, images } = buildShowcase(source())
    expect(JSON.stringify(data) + [...images.keys()].join()).not.toContain('SECRET')
    expect(data.works.map((w) => w.id)).toEqual(['w1'])
    expect(data.services.map((s) => s.id)).toEqual(['s1'])
  })
  it('keeps only published designs, and drops options tied to hidden ones', () => {
    const [s] = buildShowcase(source()).data.services
    expect(s.designs.map((d) => d.id)).toEqual(['a', 'b'])
    expect(s.addons[0].options.map((o) => [o.id, o.designIds])).toEqual([['o1', []], ['o2', ['a']]])
    expect(s.slots).toEqual({ total: 2, free: 1 })
  })
  it('lists every image once, and gives it a new path only when the signature changes', () => {
    const a = buildShowcase(source())
    expect([...a.images.values()].filter((i) => i.size !== 'chat').map((i) => i.fileId).sort()).toEqual(['big-w1', 'cover', 'f-a', 'f-b', 'small-w1'])
    expect([...a.images.values()].filter((i) => i.size === 'chat').map((i) => i.fileId).sort()).toEqual(['f-a', 'f-b'])
    expect([...buildShowcase(source({ profile: { ...source().profile, bio: 'new' } })).images.keys()]).toEqual([...a.images.keys()])
    const b = buildShowcase(source({ watermark: { text: '© Other', strength: 'medium' } }))
    expect([...b.images.keys()].some((p) => a.images.has(p))).toBe(false)
  })
  it('publishes photo and banner clean, and the profile extras only when set', () => {
    const { profile } = source()
    const plain = buildShowcase(source()).data.artist
    expect(Object.keys(plain).sort()).toEqual(['bio', 'links', 'name', 'status'])
    const full = { ...profile, timezone: 'Europe/Rome', avatarFileId: 'me', bannerFileId: 'top', bannerY: 20, email: ' a@b.it ', showLocalTime: true }
    const { data, images } = buildShowcase(source({ profile: full }))
    expect(data.artist).toMatchObject({ email: 'a@b.it', timezone: 'Europe/Rome', banner: { y: 20 } })
    expect(images.get(data.artist.avatar!)).toEqual({ fileId: 'me', size: 'avatar' })
    expect(images.get(data.artist.banner!.image)).toEqual({ fileId: 'top', size: 'banner' })
    // Nothing else may ever go out without the signature.
    expect([...images.values()].filter((i) => isPlain(i.size)).map((i) => i.fileId).sort()).toEqual(['me', 'top'])
    // A new signature text must not upload them again.
    const other = buildShowcase(source({ profile: full, watermark: { text: 'x', strength: 'light' } })).data.artist
    expect([other.avatar, other.banner]).toEqual([data.artist.avatar, data.artist.banner])
  })
  it('publishes "About me" only with a text, and signs its picture', () => {
    const { profile } = source()
    const build = (about: { title: string; text: string }[]) => buildShowcase(source({ profile: { ...profile, about, aboutFileId: 'desk' } }))
    const empty = build([{ title: 'Me', text: ' ' }])
    expect(empty.data.artist.about).toBeUndefined()
    expect([...empty.images.values()].some((i) => i.fileId === 'desk')).toBe(false)
    const { data, images } = build([{ title: 'Me', text: '' }, { title: '', text: ' hi ' }])
    expect(data.artist.about!.sections).toEqual([{ title: '', text: 'hi' }])
    expect(images.get(data.artist.about!.image!)).toEqual({ fileId: 'desk', size: 'l' })
  })
  it('publishes the terms only when written', () => {
    const { profile } = source()
    const terms = (text: string) => buildShowcase(source({ profile: { ...profile, terms: [{ title: ' T ', text }] } })).data.artist.terms
    expect(terms(' ')).toBeUndefined()
    expect(terms(' rule ')).toEqual([{ title: 'T', text: 'rule' }])
  })
  it('adds the small chat copy only to emotes', () => {
    const build = (assetType: 'emote' | 'illustration') => buildShowcase(source({ services: [{ ...source().services[0], assetType }] }))
    const { data, images } = build('emote')
    expect(images.get(data.services[0].designs[0].chat!)?.size).toBe('chat')
    const other = build('illustration')
    expect(other.data.services[0].designs[0].chat).toBeUndefined()
    expect([...other.images.values()].some((i) => i.size === 'chat')).toBe(false)
  })
  it('finds where to write: the profile email, or the one in the bio', () => {
    expect(contactEmails({ email: 'a@b.it', bio: 'old c@d.it' })).toEqual(['a@b.it'])
    expect(contactEmails({ bio: 'write c@d.it' })).toEqual(['c@d.it'])
    expect(contactEmails({ bio: 'hi' })).toEqual([])
  })
  it('spots real changes, not the passing of time', () => {
    const at = (d: string, x = {}) => contentKey(buildShowcase(source(x), new Date(d)).data)
    expect(at('2027-01-01')).toBe(at('2027-02-01'))
    expect(at('2027-01-01', { free: new Map([['s1', 0]]) })).not.toBe(at('2027-01-01'))
  })
  it('works out the status when the page is opened', () => {
    const one = (x: Partial<Service>, free = 1) => buildShowcase(source({ services: [service('s1', { slots: 2, ...x })], free: new Map([['s1', free]]) })).data.services[0]
    const timer = { tz: 'UTC', end: '2027-01-10T00:00', startStatus: 'open' as const, endStatus: 'closed' as const }
    expect(publicStatus(one({ timer }), 'open', new Date('2027-01-09T00:00Z'))).toBe('open')
    expect(publicStatus(one({ timer }), 'open', new Date('2027-01-11T00:00Z'))).toBe('closed')
    expect(publicStatus(one({}, 0), 'open')).toBe('waitlist')
    expect(publicStatus(one({}), 'closed')).toBe('closed')
    expect(publicStatus(one({ status: 'closed' }), 'open')).toBe('closed')
  })
})

/** A tiny GitHub: commits hold whole file maps, so the test reads the real outcome. */
function fakeGithub(files: Record<string, string>) {
  const blobs = new Map<string, string>()
  const trees = new Map<string, Record<string, string>>([['t0', files]])
  const commits = new Map<string, { tree: string; parent?: string }>([['c0', { tree: 't0' }]])
  const st = { head: 'c0', log: [] as string[], intercept: undefined as undefined | ((m: string, p: string) => Response | undefined) }
  let n = 0
  const json = (v: unknown, status = 200, headers?: HeadersInit) => new Response(JSON.stringify(v), { status, headers })
  const fetch = (async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.github.com/repos/me/site', '')
    const method = init.method!
    st.log.push(`${method} ${path}`)
    const special = st.intercept?.(method, path)
    if (special) return special
    const body = init.body ? JSON.parse(init.body as string) : undefined
    if (method === 'GET' && path === '') return json({ private: true, permissions: { push: true } })
    if (method === 'GET' && path === '/git/ref/heads/main') return json({ object: { sha: st.head } })
    if (method === 'GET' && path.startsWith('/git/commits/')) return json({ tree: { sha: commits.get(path.slice(13))!.tree } })
    if (method === 'GET' && path.startsWith('/git/trees/')) return json({ tree: Object.keys(trees.get(path.slice(11).split('?')[0])!).map((p) => ({ path: p, type: 'blob', sha: `s:${trees.get(path.slice(11).split('?')[0])![p]}` })) })
    const sha = path === '/git/blobs' ? `s:${body.content}` : `x${++n}`
    if (path === '/git/blobs') blobs.set(sha, body.content)
    if (path === '/git/trees') {
      const next = { ...trees.get(body.base_tree)! }
      for (const e of body.tree) if (e.sha) next[e.path] = blobs.get(e.sha)!
      else delete next[e.path]
      trees.set(sha, next)
    }
    if (path === '/git/commits') commits.set(sha, { tree: body.tree, parent: body.parents[0] })
    if (method === 'PATCH') {
      if (commits.get(body.sha)!.parent !== st.head) return json({ message: 'not a fast forward' }, 422)
      st.head = body.sha
    }
    return json({ sha })
  }) as unknown as typeof globalThis.fetch
  return { st, json, deps: { fetch, wait: async () => {} }, now: () => trees.get(commits.get(st.head)!.tree)! }
}
const target = { token: 'k', repo: 'me/site', branch: 'main' }
const input = (paths: string[], x: Partial<PublishInput> = {}): PublishInput => ({ json: '{}', paths, render: async (p) => `img:${p}`, ...x })
const site = { [MARKER]: 'm', 'index.html': 'page' }

describe('publishing to GitHub', () => {
  it('uploads only new images, removes old ones and leaves the pages alone, in one commit', async () => {
    const g = fakeGithub({ ...site, 'data/img/old.jpg': 'o', 'data/img/keep.jpg': 'k' })
    expect(await publishToGithub(target, input(['data/img/keep.jpg', 'data/img/new.jpg']), g.deps)).toEqual({ uploaded: 1, removed: 1, sha: 's:{}' })
    expect(g.now()).toEqual({ ...site, 'data/img/keep.jpg': 'k', 'data/img/new.jpg': 'img:data/img/new.jpg', [DATA_FILE]: '{}' })
    expect(g.st.log.filter((l) => l.startsWith('PATCH'))).toHaveLength(1)
  })
  it('refuses a repository that is not the site, writing nothing', async () => {
    const g = fakeGithub({ 'index.html': 'another project' })
    await expect(publishToGithub(target, input(['data/a.jpg']), g.deps)).rejects.toMatchObject({ problem: 'notShowcase' })
    expect(g.st.log.every((l) => l.startsWith('GET'))).toBe(true)
  })
  it('a long upload that stops keeps its groups and picks up from there', async () => {
    const g = fakeGithub(site)
    const paths = Array.from({ length: 150 }, (_, i) => `data/img/${i}.jpg`)
    await expect(publishToGithub(target, input(paths, { render: async (p) => { if (p === paths[120]) throw new Error('stop'); return p } }), g.deps)).rejects.toThrow('stop')
    expect(DATA_FILE in g.now()).toBe(false) // the visible page is still the previous one
    expect((await publishToGithub(target, input(paths), g.deps)).uploaded).toBe(50)
    expect(Object.keys(g.now())).toHaveLength(153)
  })
  it('never overwrites what another device published meanwhile', async () => {
    const g = fakeGithub(site)
    await expect(publishToGithub(target, input(['data/a.jpg'], { render: async () => { g.st.head = 'other'; return 'x' } }), g.deps)).rejects.toMatchObject({ problem: 'moved' })
    expect(g.st.head).toBe('other')
  })
  it('asks before replacing what another device published, even much later', async () => {
    const g = fakeGithub(site)
    const pc = await publishToGithub(target, input([], { json: 'pc 1' }), g.deps) // nothing online yet
    const again = await publishToGithub(target, input([], { json: 'pc 2', lastSha: pc.sha }), g.deps)
    for (const lastSha of [undefined, pc.sha])
      await expect(publishToGithub(target, input([], { json: 'ipad', lastSha }), g.deps)).rejects.toMatchObject({ problem: 'otherDevice' })
    expect(g.now()[DATA_FILE]).toBe('pc 2')
    await publishToGithub(target, input([], { json: 'ipad', replace: true }), g.deps)
    expect(g.now()[DATA_FILE]).toBe('ipad')
    await expect(publishToGithub(target, input([], { lastSha: again.sha }), g.deps)).rejects.toMatchObject({ problem: 'otherDevice' })
  })
  it('waits when GitHub asks to, and names the other problems', async () => {
    const g = fakeGithub(site)
    const waits: number[] = []
    let refused = false
    g.st.intercept = (m) => (m === 'POST' && !refused ? ((refused = true), g.json({ message: 'secondary rate limit' }, 403, { 'retry-after': '7' })) : undefined)
    await publishToGithub(target, input([]), { ...g.deps, wait: async (ms) => void waits.push(ms) })
    expect(waits[0]).toBe(7000)
    for (const [status, problem] of [[401, 'token'], [403, 'forbidden'], [404, 'notFound'], [409, 'empty']] as const) {
      g.st.intercept = () => g.json({ message: 'no' }, status)
      await expect(checkTarget(target, g.deps)).rejects.toMatchObject({ problem })
    }
  })
  it('reads a repository name or its address', () => {
    expect(['me/site', ' https://github.com/me/site.git ', 'https://github.com/me/site/'].map(parseRepo)).toEqual(['me/site', 'me/site', 'me/site'])
    expect([parseRepo('site'), parseRepo('https://evil.com/me/site')]).toEqual([undefined, undefined])
  })
})

describe('emails in the bio', () => {
  it('finds the addresses and leaves the rest as written', () => {
    expect(splitEmails('Ciao!\nScrivi a me.art+x@mail.co.uk.')).toEqual(['Ciao!\nScrivi a ', 'me.art+x@mail.co.uk', '.'])
    expect(splitEmails('su Twitch @me, 3@4')).toEqual(['su Twitch @me, 3@4'])
  })
})

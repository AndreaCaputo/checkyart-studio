// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { fitWithin, isAnimated } from '@/lib/portfolioImage'
import { parseTags, publicPortfolio, tagsOf } from '@/lib/publicPortfolio'
import { exportBackup, parseBackupFile, restoreBackup } from './backup'
import { db } from './db'
import { catalogRepo, isFileReferenced, portfolioRepo, setProfileImage, type PortfolioImages } from './repos'
import { defaultArtistProfile, getArtistProfile, getBackupState, patchArtistProfile, setArtistProfile } from './settings'

beforeEach(async () => {
  await db.delete()
  await db.open()
})
const img = (text: string) => ({ blob: new Blob([text], { type: 'image/webp' }), width: 10, height: 10 })
const images = (n = 'a'): PortfolioImages => ({ name: `${n}.png`, display: img(`big-${n}`), thumb: img(`small-${n}`) })
const titles = async () => (await db.portfolio.orderBy('sortOrder').toArray()).map((w) => w.title)

describe('portfolio works', () => {
  it('puts new works first, keeps a batch in order and saves a new order', async () => {
    const old = await portfolioRepo.create({ title: 'old', tags: undefined }, images()) // an upload has no tags
    expect(old).toMatchObject({ description: '', tags: [], visible: true })
    const first = await portfolioRepo.frontPosition(2)
    const a = await portfolioRepo.create({ title: 'a', sortOrder: first }, images())
    const b = await portfolioRepo.create({ title: 'b', sortOrder: first + 1 }, images())
    expect(await titles()).toEqual(['a', 'b', 'old'])
    await portfolioRepo.reorder([old.id, b.id, a.id])
    expect(await titles()).toEqual(['old', 'b', 'a'])
  })
  it('a failed save leaves no files behind', async () => {
    const bad = { title: 'x', description: (() => 1) as unknown as string } // functions cannot be stored
    await expect(portfolioRepo.create(bad, images())).rejects.toThrow()
    expect([await db.portfolio.count(), await db.files.count()]).toEqual([0, 0])
  })
  it('replacing or deleting cleans up its images, but never one still in use', async () => {
    const w = await portfolioRepo.create({ title: 'w' }, images())
    await portfolioRepo.update(w.id, { title: 'w2', date: undefined }, images('b'))
    expect(await db.files.count()).toBe(2)
    const now = (await db.portfolio.get(w.id))!
    expect(await (await db.files.get(now.fileId))!.blob.text()).toBe('big-b')
    expect(await isFileReferenced(now.thumbFileId)).toBe(true)
    await catalogRepo.create({ name: 'c', assetType: 'emote', imageFileId: now.fileId })
    await portfolioRepo.remove(w.id)
    expect(await db.files.toCollection().primaryKeys()).toEqual([now.fileId])
  })
  it('travels in the backup and wakes up the backup reminder', async () => {
    expect((await getBackupState()).changed).toBeUndefined()
    const w = await portfolioRepo.create({ title: 'w', tags: ['Emote'], visible: false }, images())
    expect((await getBackupState()).changed).toBe(w.updatedAt)
    const doc = await parseBackupFile(await exportBackup())
    await db.portfolio.clear()
    await db.files.clear()
    await restoreBackup(doc)
    expect(await db.portfolio.get(w.id)).toEqual(w)
    expect(await (await db.files.get(w.thumbFileId))!.blob.text()).toBe('small-a')
  })
  it('a 3.2 backup (format 4, no portfolio) still restores', async () => {
    const doc = JSON.parse(await (await exportBackup()).text())
    delete doc.tables.portfolio
    await restoreBackup(await parseBackupFile(new Blob([JSON.stringify({ ...doc, formatVersion: 4, schemaVersion: 6 })])))
    expect(await db.portfolio.count()).toBe(0)
    expect(await db.categories.count()).toBeGreaterThan(0)
  })
})

describe('profile photo and banner', () => {
  const pic = (name: string) => ({ name, blob: new Blob([name], { type: 'image/jpeg' }), width: 1, height: 1 })
  it('are saved at once, replace the old file, and travel in backups', async () => {
    await setArtistProfile({ ...defaultArtistProfile(), bio: 'mine' })
    await setProfileImage('avatarFileId', pic('one'))
    await patchArtistProfile({ bannerY: 10 })
    const first = (await getArtistProfile()).avatarFileId!
    expect(await isFileReferenced(first)).toBe(true)
    await setProfileImage('avatarFileId', pic('two'))
    await setProfileImage('bannerFileId', pic('top'))
    await setProfileImage('aboutFileId', pic('desk'))
    expect(await isFileReferenced((await getArtistProfile()).aboutFileId!)).toBe(true)
    expect(await db.files.get(first)).toBeUndefined()
    const before = await getArtistProfile()
    expect(before.bio).toBe('mine')
    expect(before.bannerY).toBeUndefined() // a new banner starts from the middle

    const doc = await parseBackupFile(await exportBackup())
    await setProfileImage('avatarFileId')
    expect(await db.files.get(before.avatarFileId!)).toBeUndefined()
    await restoreBackup(doc)
    const after = await getArtistProfile()
    expect(after.avatarFileId).toBe(before.avatarFileId)
    expect((await db.files.get(after.avatarFileId!))?.name).toBe('two')
    expect((await db.files.get(after.bannerFileId!))?.name).toBe('top')
  })
})

describe('what a client may see', () => {
  it('only visible works, in order, with listed fields only', async () => {
    await portfolioRepo.create({ title: 'second' }, images())
    await portfolioRepo.create({ title: 'first' }, images())
    await portfolioRepo.create({ title: 'secret', visible: false }, images())
    const profile = { ...defaultArtistProfile(), links: [{ label: 'ok', url: 'https://a.it' }, { label: 'bad', url: 'javascript:alert(1)' }], secret: 'x' }
    const out = publicPortfolio((await db.portfolio.toArray()).map((w) => ({ ...w, internal: 'x' })), profile)
    expect(out.works.map((w) => w.title)).toEqual(['first', 'second'])
    expect(Object.keys(out.works[0]).sort()).toEqual(['date', 'description', 'fileId', 'id', 'tags', 'thumbFileId', 'title'])
    expect(Object.keys(out.artist).sort()).toEqual(['bio', 'links', 'name', 'status'])
    expect(out.artist.links.map((l) => l.label)).toEqual(['ok'])
  })
  it('tags', () => {
    expect(parseTags(' Emote, chibi,,emote ')).toEqual(['Emote', 'chibi'])
    expect(tagsOf([{ tags: ['b', 'a'] }, { tags: ['b'] }])).toEqual(['b', 'a'])
  })
})

describe('image rules', () => {
  const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
  it('spots animated files', () => {
    expect(isAnimated(bytes('GIF89a....'))).toBe(true)
    expect(isAnimated(bytes('RIFF....WEBPVP8X..........ANIM'))).toBe(true)
    expect(isAnimated(bytes('RIFF....WEBPVP8 ..........'))).toBe(false)
    expect(isAnimated(bytes('\x89PNG\r\n\x1a\n....IHDR.....acTL'))).toBe(true)
    expect(isAnimated(bytes('\x89PNG\r\n\x1a\n....IHDR.....IDAT'))).toBe(false)
  })
  it('shrinks to fit and never enlarges', () => {
    expect(fitWithin(6000, 3000, 2400)).toEqual({ width: 2400, height: 1200 })
    expect(fitWithin(112, 112, 600)).toEqual({ width: 112, height: 112 })
  })
})

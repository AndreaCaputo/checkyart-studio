// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import { catalogRepo, servicesRepo } from '@/db/repos'
import { saveServiceWithDesigns } from './serviceSave'

const png = (n: number) => new Blob([new Uint8Array([137, 80, 78, 71, n])], { type: 'image/png' })

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('saveServiceWithDesigns', () => {
  it('creates service + new designs with the service prefix, keeping the form order', async () => {
    const old = await catalogRepo.create({ name: 'Old', assetType: 'emote' }, { prefix: 'CST' })
    const { id, created } = await saveServiceWithDesigns({
      data: { name: 'Summer', categoryId: 'cat-ych', assetType: 'emote', prefix: 'YSU', status: 'open' },
      linked: [{ newAsset: { name: 'Eating', file: png(1) } }, { existingId: old.id }, { newAsset: { name: ' Sleeping ' } }],
      cover: { file: png(9) },
    })
    const s = await servicesRepo.get(id)
    expect(s?.catalogItemIds).toEqual([created[0], old.id, created[1]])
    const a = await catalogRepo.get(created[0])
    const b = await catalogRepo.get(created[1])
    expect([a?.code, b?.code]).toEqual(['YSU001', 'YSU002'])
    expect(b?.name).toBe('Sleeping')
    expect(a?.imageFileId).toBeTruthy()
    expect(s?.coverFileId).toBeTruthy()
  })

  it('edit: changed prefix applies only to new assets, old codes stay', async () => {
    const first = await saveServiceWithDesigns({
      data: { name: 'S', categoryId: 'cat-ych', assetType: 'emote', prefix: 'YSU' },
      linked: [{ newAsset: { name: 'A' } }],
      cover: {},
    })
    const { created } = await saveServiceWithDesigns({
      serviceId: first.id,
      data: { name: 'S', categoryId: 'cat-ych', assetType: 'emote', prefix: 'YSX' },
      linked: [{ newAsset: { name: 'B' } }, { existingId: first.created[0] }],
      cover: {},
    })
    expect((await catalogRepo.get(first.created[0]))?.code).toBe('YSU001')
    expect((await catalogRepo.get(created[0]))?.code).toBe('YSX001')
    expect((await servicesRepo.get(first.id))?.catalogItemIds).toEqual([created[0], first.created[0]])
  })

  it('rejects an invalid prefix before reserving any code', async () => {
    await expect(
      saveServiceWithDesigns({
        data: { name: 'S', categoryId: 'cat-ych', assetType: 'emote', prefix: 'Y1' },
        linked: [{ newAsset: { name: 'A' } }],
        cover: {},
      }),
    ).rejects.toThrow()
    expect(await db.catalogItems.count()).toBe(0)
  })

  it('replacing the cover deletes the old unreferenced file', async () => {
    const { id } = await saveServiceWithDesigns({
      data: { name: 'S', categoryId: 'cat-ych', assetType: 'emote', prefix: 'YSU' },
      linked: [],
      cover: { file: png(1) },
    })
    const oldCover = (await servicesRepo.get(id))!.coverFileId!
    await saveServiceWithDesigns({ serviceId: id, data: { name: 'S', categoryId: 'cat-ych', assetType: 'emote', prefix: 'YSU' }, linked: [], cover: { file: png(2) } })
    expect(await db.files.get(oldCover)).toBeUndefined()
    await saveServiceWithDesigns({ serviceId: id, data: { name: 'S', categoryId: 'cat-ych', assetType: 'emote', prefix: 'YSU' }, linked: [], cover: { removed: true } })
    expect((await servicesRepo.get(id))?.coverFileId).toBeUndefined()
    expect(await db.files.count()).toBe(0)
  })
})

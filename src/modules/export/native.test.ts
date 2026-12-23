import { describe, expect, it, vi } from 'vitest'
import type { Order, SliceItem, StoredFile } from '@/db/types'
import { db } from '@/db/db'
import { sliceSetsRepo } from '@/db/repos'
import * as files from '@/db/files'
import { DEFAULT_NAMING } from './naming'
import { outdatedSlices, planExport, summarize, summarizeNative } from './exportPlan'
import { DEFAULT_EXPORT_SPECS } from './platformSpecs'
import { generateFiles } from './render'
import { sizeForWidth } from './sizePlan'

const item = (cellIndex: number, name: string, assetType: SliceItem['assetType'], extra: Partial<SliceItem> = {}): SliceItem => ({
  cellIndex,
  code: `A${cellIndex}`,
  name,
  assetType,
  fileId: `f${cellIndex}`,
  ...extra,
})
const plan = (items: SliceItem[], platforms: ('twitch' | 'discord')[] = []) =>
  planExport({ clientName: 'Luna', masterSize: 448, items, platforms, specs: DEFAULT_EXPORT_SPECS, naming: DEFAULT_NAMING })

describe('native files in the plan', () => {
  it('exports an illustration-only order without platforms, once, with no preview copy', () => {
    const p = plan([item(0, 'Portrait', 'illustration')])
    expect(p.map((x) => x.zipPath)).toEqual(['Luna_Commission/Illustrations/Luna_Portrait.png'])
    expect(p[0]).toMatchObject({ kind: 'native', size: { label: '', width: 0 } })
    expect(p[0].platform).toBeUndefined()
  })
  it('uses one folder per type, apart from the Twitch platform folder, with unique names', () => {
    const p = plan([item(0, 'A', 'twitch'), item(1, 'A', 'twitch'), item(2, 'A', 'other')], ['twitch'])
    expect(p.map((x) => x.zipPath)).toEqual([
      'Luna_Commission/Twitch Assets/Luna_A.png',
      'Luna_Commission/Twitch Assets/Luna_A_2.png',
      'Luna_Commission/Assets/Luna_A.png',
    ])
  })
  it('leaves the emote and badge files of a mixed cart untouched', () => {
    const sized = [item(0, 'Hype', 'emote'), item(1, 'Tier', 'badge')]
    const strip = (l: ReturnType<typeof plan>) => l.filter((x) => x.kind !== 'native')
    const mixed = plan([...sized, item(2, 'Portrait', 'illustration')], ['twitch', 'discord'])
    expect(strip(mixed)).toEqual(plan(sized, ['twitch', 'discord']))
    expect(strip(mixed)).toHaveLength(10)
    expect(mixed.filter((x) => x.kind === 'native')).toHaveLength(1)
  })
  it('is summarized apart and never missing from a platform', () => {
    const items = [item(0, 'Hype', 'emote'), item(1, 'P', 'illustration'), item(2, 'Q', 'twitch'), item(3, 'R', 'twitch')]
    expect(summarize(items, ['twitch'], DEFAULT_EXPORT_SPECS)[0]).toMatchObject({ total: 3, missing: [] })
    expect(summarize(items.slice(1), ['twitch'], DEFAULT_EXPORT_SPECS)[0]).toMatchObject({ rows: [], missing: [] })
    expect(summarizeNative(items)).toEqual([
      { assetType: 'illustration', files: 1 },
      { assetType: 'twitch', files: 2 },
    ])
  })
})

describe('Twitch panel', () => {
  it('has a fixed width and proportional height', () => {
    expect(sizeForWidth(1280, 400, 320)).toEqual({ width: 320, height: 100, upscaled: false })
    expect(sizeForWidth(1001, 333, 320)).toEqual({ width: 320, height: 106, upscaled: false })
    expect(sizeForWidth(5000, 2, 320).height).toBe(1)
    expect(sizeForWidth(160, 50, 320)).toEqual({ width: 320, height: 100, upscaled: true })
  })
  it('only applies to Twitch assets', () => {
    const [a, b] = plan([item(0, 'A', 'illustration', { panel: true }), item(1, 'B', 'twitch', { panel: true })])
    expect(a.size.width).toBe(0)
    expect(b.size).toEqual({ label: '320', width: 320, height: 0 })
  })
  it('is saved on the slice', async () => {
    const set = await sliceSetsRepo.create({ clientName: 'Luna', masterSize: 448, items: [item(0, 'A', 'twitch'), item(1, 'B', 'twitch')] })
    await Promise.all([sliceSetsRepo.setPanel(set.id, 'f0', true), sliceSetsRepo.setPanel(set.id, 'f1', true)])
    expect((await db.sliceSets.get(set.id))!.items.map((i) => i.panel)).toEqual([true, true])
    await sliceSetsRepo.setPanel(set.id, 'f0', false)
    expect((await db.sliceSets.get(set.id))!.items.map((i) => i.panel)).toEqual([false, true])
  })
})

it('copies the native master as it is and reports its real size', async () => {
  const blob = new Blob(['bytes'], { type: 'image/png' })
  vi.spyOn(files, 'getFile').mockResolvedValue({ blob, width: 1920, height: 1080 } as StoredFile)
  const [f] = await generateFiles(plan([item(0, 'P', 'illustration')]), () => {})
  expect(f.blob).toBe(blob)
  expect(f).toMatchObject({ size: { width: 1920, height: 1080 }, bytes: 5, upscaled: false, tooBig: false })
})

it('finds slices cut as emotes although their line is native', () => {
  const order = { items: [{ id: 'l1', assetType: 'illustration' }, { id: 'l2', assetType: 'emote' }] } as Order
  const old = item(0, 'P', 'emote', { itemId: 'l1' })
  expect(outdatedSlices([old, item(1, 'E', 'emote', { itemId: 'l2' }), item(2, 'N', 'illustration', { itemId: 'l1' }), item(3, 'X', 'emote')], order)).toEqual([old])
  expect(outdatedSlices([old], null)).toEqual([])
})

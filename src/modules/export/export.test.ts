import { describe, expect, it } from 'vitest'
import type { SliceItem } from '@/db/types'
import { fitContain, planSizeChain, planSteps } from './sizePlan'
import { DEFAULT_NAMING, dedupeNames, renderPattern, sanitizeFileName, validatePattern } from './naming'
import { badgeTiers, buildZipPath, commissionFolder, exceedsLimit, planExport, summarize, zipFileName } from './exportPlan'
import { DEFAULT_EXPORT_SPECS, formatsLabel, specFor } from './platformSpecs'
import { mergeNaming } from './namingSettings'
import { parseSizeList, sameSpec } from './specEdit'

const item = (cellIndex: number, name: string, assetType: SliceItem['assetType'] = 'emote', tier?: string): SliceItem => ({
  cellIndex,
  code: `E${String(cellIndex + 1).padStart(2, '0')}`,
  name,
  assetType,
  fileId: `f${cellIndex}`,
  tier,
})

describe('size planning', () => {
  it('exact halving is a single step', () => {
    expect(planSteps(112, 56)).toEqual({ steps: [56], upscale: false })
    expect(planSteps(56, 28).steps).toEqual([28])
  })
  it('halves while > 2× target, then a final step', () => {
    expect(planSteps(1000, 112).steps).toEqual([500, 250, 125, 112])
    expect(planSteps(1024, 128).steps).toEqual([512, 256, 128])
    expect(planSteps(200, 128).steps).toEqual([128])
  })
  it('flags upscales and no-ops', () => {
    expect(planSteps(64, 112)).toEqual({ steps: [112], upscale: true })
    expect(planSteps(112, 112)).toEqual({ steps: [], upscale: false })
  })
  it('chains 112→56→28 from previous outputs', () => {
    const jobs = planSizeChain(1024, [28, 112, 56])
    expect(jobs.map((j) => [j.target, j.from, j.steps])).toEqual([
      [112, 'master', [512, 256, 128, 112]],
      [56, 112, [56]],
      [28, 56, [28]],
    ])
  })
  it('fitContain keeps proportions centered', () => {
    expect(fitContain(200, 100, 112, 112)).toEqual({ dw: 112, dh: 56, dx: 0, dy: 28 })
  })
})

describe('naming', () => {
  it('renders the default emote pattern', () => {
    expect(renderPattern(DEFAULT_NAMING.emote, { client: 'Luna Vtuber', name: 'Eating', size: 112 })).toBe('LunaVtuber_Eating_112')
  })
  it('drops separators around empty tokens', () => {
    expect(renderPattern(DEFAULT_NAMING.badge, { client: 'LunaVtuber', tier: 'Level1', size: '' })).toBe('LunaVtuber_Badge_Level1')
    expect(renderPattern('{client}_{code}_{name}', { client: 'A', name: 'Hi' })).toBe('A_Hi')
  })
  it('keeps unknown tokens literally (cleaned of braces)', () => {
    expect(renderPattern('{client}_{foo}', { client: 'A' })).toBe('A_foo')
  })
  it('removes Windows-invalid characters from tokens', () => {
    expect(renderPattern('{client}_{name}', { client: 'Lu:na', name: 'What?/<3' })).toBe('Luna_What3')
  })
  it('validates patterns', () => {
    expect(validatePattern('')).toBeTruthy()
    expect(validatePattern('{client}_{bogus}')).toMatch(/bogus/)
    expect(validatePattern('{client}_{size}')).toBeTruthy()
    expect(validatePattern('{client}_{name}_{size}')).toBeUndefined()
  })
})

describe('sanitizeFileName', () => {
  it('handles reserved names, also with extension', () => {
    expect(sanitizeFileName('CON')).toBe('_CON')
    expect(sanitizeFileName('con.png')).toBe('_con.png')
    expect(sanitizeFileName('lpt1.png')).toBe('_lpt1.png')
    expect(sanitizeFileName('console.png')).toBe('console.png')
  })
  it('trims trailing dots/spaces and invalid chars', () => {
    expect(sanitizeFileName('Name. . ')).toBe('Name')
    expect(sanitizeFileName('a<b>c|d*.png')).toBe('abcd.png')
    expect(sanitizeFileName('my file.png')).toBe('my_file.png')
  })
  it('falls back when empty', () => {
    expect(sanitizeFileName('???')).toBe('file')
    expect(sanitizeFileName('...', 'x')).toBe('x')
  })
})

describe('de-duplication', () => {
  it('appends _2, _3 case-insensitively', () => {
    expect(dedupeNames(['A/Eat.png', 'A/eat.png', 'A/Eat.png', 'B/Eat.png'])).toEqual(['A/Eat.png', 'A/eat_2.png', 'A/Eat_3.png', 'B/Eat.png'])
  })
  it('skips suffixes already taken', () => {
    expect(dedupeNames(['x_2.png', 'x.png', 'x.png'])).toEqual(['x_2.png', 'x.png', 'x_3.png'])
  })
})

describe('zip paths & plan', () => {
  it('builds folder paths', () => {
    expect(commissionFolder('Luna Vtuber')).toBe('LunaVtuber_Commission')
    expect(buildZipPath('Luna', 'twitch', 'a.png')).toBe('Luna_Commission/Twitch/a.png')
    expect(buildZipPath('Luna', 'youtube', 'a.png')).toBe('Luna_Commission/YouTube/a.png')
    expect(buildZipPath('Luna', 'preview', 'a.png')).toBe('Luna_Commission/Preview/a.png')
    expect(zipFileName('Luna', new Date('2026-12-18T10:00:00Z'))).toBe('Luna_Commission_2026-12-18.zip')
    expect(commissionFolder('')).toBe('Client_Commission')
  })
  it('defaults badge tiers to Level<n> by cell order', () => {
    const t = badgeTiers([item(5, 'b', 'badge'), item(2, 'a', 'badge'), item(0, 'e'), item(7, 'c', 'badge', '6 months')])
    expect([...t.entries()]).toEqual([
      [2, 'Level1'],
      [5, 'Level2'],
      [7, '6months'],
    ])
  })
  it('plans only requested platforms with spec names', () => {
    const items = [item(0, 'Eating'), item(1, 'Eating'), item(2, 'Tier', 'badge')]
    const plan = planExport({ clientName: 'LunaVtuber', masterSize: 1024, items, platforms: ['twitch', 'discord'], specs: DEFAULT_EXPORT_SPECS, naming: DEFAULT_NAMING })
    const paths = plan.map((p) => p.zipPath)
    expect(paths).toContain('LunaVtuber_Commission/Twitch/LunaVtuber_Eating_112.png')
    expect(paths).toContain('LunaVtuber_Commission/Twitch/LunaVtuber_Eating_112_2.png')
    expect(paths).toContain('LunaVtuber_Commission/Twitch/LunaVtuber_Badge_Level1_72.png')
    expect(paths).toContain('LunaVtuber_Commission/Discord/LunaVtuber_Eating_128.png')
    expect(paths).toContain('LunaVtuber_Commission/Discord/LunaVtuber_Badge_Level1.png')
    expect(paths).toContain('LunaVtuber_Commission/Preview/LunaVtuber_Eating_1024.png')
    expect(paths.some((p) => p.includes('/YouTube/'))).toBe(false)
    // twitch: 2 emotes × 3 + 1 badge × 3 = 9; discord: 2 + 1 = 3; previews 3
    expect(plan.length).toBe(15)
    expect(new Set(paths.map((p) => p.toLowerCase())).size).toBe(paths.length)
    expect(plan.find((p) => p.platform === 'discord')?.maxFileKB).toBe(256)
  })
  it('summarizes N assets × M sizes', () => {
    const s = summarize([item(0, 'a'), item(1, 'b'), item(2, 'c', 'badge')], ['twitch', 'youtube'], DEFAULT_EXPORT_SPECS)
    expect(s[0]).toMatchObject({ platform: 'twitch', total: 9 })
    expect(s[0].rows[0]).toMatchObject({ assetType: 'emote', assets: 2, files: 6 })
    expect(s[1].total).toBe(3)
  })
  it('checks file size limits strictly', () => {
    expect(exceedsLimit(256 * 1024, 256)).toBe(true)
    expect(exceedsLimit(256 * 1024 - 1, 256)).toBe(false)
    expect(exceedsLimit(10_000_000, undefined)).toBe(false)
  })
})

describe('platform specs', () => {
  it('keep verified defaults and public helpers', () => {
    expect(specFor(DEFAULT_EXPORT_SPECS, 'twitch', 'emote')?.sizes.map((s) => s.width)).toEqual([112, 56, 28])
    expect(specFor(DEFAULT_EXPORT_SPECS, 'twitch', 'badge')?.sizes.map((s) => s.width)).toEqual([72, 36, 18])
    expect(specFor(DEFAULT_EXPORT_SPECS, 'discord', 'emote')?.maxFileKB).toBe(256)
    expect(formatsLabel(DEFAULT_EXPORT_SPECS, ['twitch'], 'emote')).toEqual(['EMOTES: 112 / 56 / 28 PX'])
  })
  it('merges naming settings with defaults', () => {
    expect(mergeNaming(undefined)).toEqual(DEFAULT_NAMING)
    expect(mergeNaming({ emote: '{name}_{size}', badge: '' })).toEqual({ emote: '{name}_{size}', badge: DEFAULT_NAMING.badge })
  })
})

describe('spec editor helpers', () => {
  it('parses size lists', () => {
    expect(parseSizeList('112, 56 28px; 0 -3 5000 abc 1.5')).toEqual([112, 56, 28])
  })
  it('compares specs', () => {
    const a = DEFAULT_EXPORT_SPECS[0]
    expect(sameSpec(a, { ...a, sizes: [...a.sizes] })).toBe(true)
    expect(sameSpec(a, { ...a, maxFileKB: 10 })).toBe(false)
    expect(sameSpec(a, undefined)).toBe(false)
  })
})

describe('pattern without {size}', () => {
  it('appends the size on multi-size platforms instead of _2/_3', () => {
    const plan = planExport({
      clientName: 'Luna',
      masterSize: 512,
      items: [item(0, 'Eating')],
      platforms: ['twitch', 'discord'],
      specs: DEFAULT_EXPORT_SPECS,
      naming: { emote: '{client}_{name}', badge: DEFAULT_NAMING.badge },
    })
    expect(plan.filter((p) => p.kind === 'asset').map((p) => p.fileName)).toEqual([
      'Luna_Eating_112.png',
      'Luna_Eating_56.png',
      'Luna_Eating_28.png',
      'Luna_Eating.png',
    ])
  })
})

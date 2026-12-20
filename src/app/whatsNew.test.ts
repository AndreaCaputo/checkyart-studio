import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { CheckyartDB } from '@/db/db'
import { APP_VERSION } from '@/db/backup'
import { CHANGELOG } from './changelog'
import { markVersionSeen, pendingUpdateNotice } from './whatsNew'

let n = 0
const fresh = async () => {
  const d = new CheckyartDB(`wn-${Date.now()}-${n++}`)
  await d.open()
  return d
}

describe('update notice', () => {
  it('stays quiet on a fresh install and remembers the version', async () => {
    const d = await fresh()
    expect(await pendingUpdateNotice(d)).toBeNull()
    expect(await pendingUpdateNotice(d)).toBeNull()
  })

  it('announces once on a device that already had data (updated from 2.0)', async () => {
    const d = await fresh()
    await d.clients.put({ id: 'c1', code: 'CLT-001', name: 'Luna' } as never)
    expect(await pendingUpdateNotice(d)).toBe(APP_VERSION)
    await markVersionSeen(d)
    expect(await pendingUpdateNotice(d)).toBeNull()
  })

  it('announces when the stored version is older', async () => {
    const d = await fresh()
    await d.settings.put({ key: 'lastSeenVersion', value: '2.0.0' })
    expect(await pendingUpdateNotice(d)).toBe(APP_VERSION)
  })
})

describe('changelog', () => {
  it('has an entry for the installed version, newest first', () => {
    expect(CHANGELOG[0].version).toBe(APP_VERSION)
    const dates = CHANGELOG.map((e) => e.date)
    expect([...dates].sort().reverse()).toEqual(dates)
  })

  it('is bilingual: every entry has it and en with the same structure', () => {
    for (const e of CHANGELOG) {
      for (const lang of ['it', 'en'] as const) {
        expect(e[lang].headline.trim().length, `${e.version} ${lang} headline`).toBeGreaterThan(0)
      }
      expect(e.en.sections.length, `${e.version} section count`).toBe(e.it.sections.length)
      e.it.sections.forEach((s, i) => {
        const en = e.en.sections[i]
        expect(en.items.length, `${e.version} "${s.title}" item count`).toBe(s.items.length)
      })
    }
  })
})

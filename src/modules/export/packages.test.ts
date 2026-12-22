// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { db } from '@/db/db'
import { saveFile } from '@/db/files'
import { extrasRoot } from './exportPlan'
import { buildZip } from './render'

// JSZip reads Blobs through FileReader, which Node does not have.
globalThis.FileReader ??= class {
  result: ArrayBuffer | null = null
  onload: ((e: unknown) => void) | null = null
  onerror: ((e: unknown) => void) | null = null
  readAsArrayBuffer(blob: Blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = buf
      this.onload?.({ target: this })
    }, this.onerror ?? undefined)
  }
} as unknown as typeof FileReader

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const blob = (n: number) => new Blob([new Uint8Array([1, 2, 3, n])], { type: 'image/png' })
const asset = { zipPath: 'Luna_Commission/Twitch/a.png', blob: blob(0) }
const read = async (zip: Blob) => JSZip.loadAsync(await zip.arrayBuffer())
const paths = (zip: JSZip) => Object.values(zip.files).filter((f) => !f.dir).map((f) => f.name).sort()

describe('buildZip with packages', () => {
  it('copies package files untouched under Extras and reports missing ones', async () => {
    const fileId = await saveFile(blob(7), 'package', 'badge1.png')
    const packages = [
      {
        name: 'FREE Badges',
        files: [
          { id: 'f1', name: 'badge1.png', fileId },
          { id: 'f2', name: 'gone.png', fileId: 'nope' },
        ],
      },
    ]
    const r = await buildZip([asset], { packages, root: extrasRoot('Luna') })
    expect(r.missing).toEqual(['gone.png'])
    const zip = await read(r.blob)
    expect(paths(zip)).toEqual(['Luna_Commission/Extras/FREE Badges/badge1.png', asset.zipPath])
    const bytes = await zip.file('Luna_Commission/Extras/FREE Badges/badge1.png')!.async('uint8array')
    expect([...bytes]).toEqual([1, 2, 3, 7])
  })

  it('is unchanged without packages', async () => {
    const r = await buildZip([asset])
    expect(r.missing).toEqual([])
    expect(paths(await read(r.blob))).toEqual([asset.zipPath])
  })
})

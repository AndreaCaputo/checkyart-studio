// @vitest-environment node
import 'fake-indexeddb/auto'
import { describe, expect, it, beforeEach } from 'vitest'
import { CheckyartDB } from './db'
import { nextCode, peekCode, setCodePrefixes, getCodePrefixes } from './codes'
import { newRecord } from './records'
import { saveFile } from './files'
import { exportBackup, parseBackupFile, restoreBackup, summarizeBackup, validateBackup, BackupError } from './backup'
import type { Client } from './types'

let n = 0
const freshDb = () => new CheckyartDB(`test-${Date.now()}-${n++}`)

describe('progressive codes', () => {
  let database: CheckyartDB
  beforeEach(() => { database = freshDb() })

  it('generates sequential, padded codes per kind', async () => {
    expect(await nextCode('client', database)).toBe('CLT-001')
    expect(await nextCode('client', database)).toBe('CLT-002')
    expect(await nextCode('order', database)).toBe('ORD-0001')
    expect(await nextCode('catalog:ych', database)).toBe('YSU001')
    expect(await peekCode('client', database)).toBe('CLT-003')
  })

  it('never duplicates under concurrent calls', async () => {
    const codes = await Promise.all(Array.from({ length: 25 }, () => nextCode('client', database)))
    expect(new Set(codes).size).toBe(25)
  })

  it('starts a fresh sequence when a prefix changes', async () => {
    await nextCode('client', database)
    const p = await getCodePrefixes(database)
    await setCodePrefixes({ ...p, client: 'CL' }, database)
    expect(await nextCode('client', database)).toBe('CL001')
  })
})

describe('backup & restore', () => {
  it('round-trips tables and binary files into another installation', async () => {
    const src = freshDb()
    const client: Client = newRecord({
      code: 'CLT-001', username: 'luna', displayName: 'LunaVtuber', platform: 'VGen', notes: '', archived: false,
    })
    await src.clients.add(client)
    await nextCode('client', src)
    const bytes = new Uint8Array(70000).map((_, i) => i % 251)
    const fileId = await saveFile(new Blob([bytes], { type: 'image/png' }), 'reference', 'ref.png', src)

    const blob = await exportBackup(src)
    const doc = await parseBackupFile(blob)
    expect(summarizeBackup(doc).counts).toMatchObject({ clients: 1, files: 1, counters: 1 })

    const dst = freshDb()
    await dst.clients.add(newRecord({ ...client, code: 'OLD-1', displayName: 'to be replaced' }))
    await restoreBackup(doc, dst)

    const clients = await dst.clients.toArray()
    expect(clients).toHaveLength(1)
    expect(clients[0].displayName).toBe('LunaVtuber')
    const f = await dst.files.get(fileId)
    expect(f?.mime).toBe('image/png')
    expect(new Uint8Array(await f!.blob.arrayBuffer())).toEqual(bytes)
    expect(await nextCode('client', dst)).toBe('CLT-002')
  })

  it('rejects invalid documents with readable errors', () => {
    expect(() => validateBackup({ foo: 1 })).toThrow(BackupError)
    expect(() => validateBackup({ format: 'checkyart-backup', formatVersion: 99, tables: {}, files: [] })).toThrow(/più recente/)
    expect(() =>
      validateBackup({ format: 'checkyart-backup', formatVersion: 1, tables: { clients: [{ noid: 1 }] }, files: [] }),
    ).toThrow(/clients/)
  })

  it('leaves existing data untouched if restore fails midway', async () => {
    const dst = freshDb()
    await dst.clients.add(newRecord({ code: 'CLT-001', username: 'a', displayName: 'Keep', platform: '', notes: '', archived: false }))
    const dup = { id: 'x', code: 'SAME', schemaVersion: 1, createdAt: '', updatedAt: '' }
    const doc = validateBackup({
      format: 'checkyart-backup', formatVersion: 1, exportedAt: '', appVersion: '',
      tables: { clients: [dup, { ...dup, id: 'y' }] }, files: [],
    })
    await expect(restoreBackup(doc, dst)).rejects.toThrow()
    expect((await dst.clients.toArray())[0].displayName).toBe('Keep')
  })
})

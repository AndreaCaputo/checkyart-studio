import { db, type CheckyartDB } from './db'
import { newRecord } from './records'
import type { FileKind, StoredFile, UUID } from './types'

async function imageSize(blob: Blob): Promise<{ width?: number; height?: number }> {
  if (!blob.type.startsWith('image/') || typeof createImageBitmap !== 'function') return {}
  try {
    const bmp = await createImageBitmap(blob)
    const size = { width: bmp.width, height: bmp.height }
    bmp.close()
    return size
  } catch {
    return {}
  }
}

/* ---------- content hashing (duplicate detection) ---------- */

/** 53-bit JS hash for contexts without crypto.subtle (plain HTTP on the LAN). */
function cyrb53(bytes: Uint8Array, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 2654435761)
    h2 = Math.imul(h2 ^ bytes[i], 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

/** Hex content hash: SHA-256 when available, else a JS hash. Prefixed with the size. */
export async function hashBlob(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer()
  if (globalThis.crypto?.subtle) {
    const d = await crypto.subtle.digest('SHA-256', buf)
    return 's256:' + [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  return `j53:${blob.size}:` + cyrb53(new Uint8Array(buf))
}

/** Files with the same content (any kind), for "already uploaded" checks. */
export async function findFilesByHash(hash: string, database: CheckyartDB = db): Promise<StoredFile[]> {
  return database.files.where('hash').equals(hash).toArray()
}

/**
 * Hash files saved before v3. Runs after the DB opens (hashing is async and
 * cannot run inside the Dexie upgrade transaction).
 */
export async function backfillFileHashes(database: CheckyartDB = db): Promise<number> {
  const ids = (await database.files.filter((f) => !f.hash && f.kind === 'catalog').primaryKeys()) as UUID[]
  for (const id of ids) {
    const f = await database.files.get(id)
    if (f) await database.files.update(id, { hash: await hashBlob(f.blob) })
  }
  return ids.length
}

/** Store a Blob/File in IndexedDB and return its id. */
export async function saveFile(
  blob: Blob,
  kind: FileKind,
  name = (blob as File).name ?? 'file',
  database: CheckyartDB = db,
): Promise<UUID> {
  const dims = await imageSize(blob)
  const hash = kind === 'catalog' || kind === 'reference' ? await hashBlob(blob) : undefined
  const rec: StoredFile = newRecord({
    kind,
    hash,
    name,
    mime: blob.type || 'application/octet-stream',
    size: blob.size,
    ...dims,
    blob,
  })
  await database.files.add(rec)
  return rec.id
}

export async function getFile(id: UUID, database: CheckyartDB = db) {
  return database.files.get(id)
}

export async function deleteFiles(ids: UUID[], database: CheckyartDB = db) {
  if (ids.length) await database.files.bulkDelete(ids)
}

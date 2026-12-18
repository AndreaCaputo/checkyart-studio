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

/** Store a Blob/File in IndexedDB and return its id. */
export async function saveFile(
  blob: Blob,
  kind: FileKind,
  name = (blob as File).name ?? 'file',
  database: CheckyartDB = db,
): Promise<UUID> {
  const dims = await imageSize(blob)
  const rec: StoredFile = newRecord({
    kind,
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

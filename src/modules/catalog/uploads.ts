/** Duplicate-aware preparation of uploaded design images (nothing is saved here). */
import { hashBlob } from '@/db/files'
import { catalogRepo } from '@/db/repos'
import { uuid } from '@/db/records'
import type { CatalogItem } from '@/db/types'
import { batchDuplicates } from './assets'
import { cleanFilename } from './naming'

export interface PendingAsset {
  key: string
  file?: File
  name: string
  hash?: string
  /** Existing catalog assets with exactly the same image. */
  duplicates: CatalogItem[]
  /** Key of an earlier pending upload with the same image. */
  sameAs?: string
  /** The user chose to create it anyway despite `duplicates`. */
  keepAnyway?: boolean
}

export async function imageDuplicates(file: Blob, excludeId?: string): Promise<{ hash: string; duplicates: CatalogItem[] }> {
  const hash = await hashBlob(file)
  const duplicates = (await catalogRepo.withImageHash(hash)).filter((i) => i.id !== excludeId)
  return { hash, duplicates }
}

/** Hash new files and flag duplicates against the catalog and against `already` + the batch itself. */
export async function preparePending(files: File[], already: PendingAsset[] = []): Promise<PendingAsset[]> {
  const fresh: PendingAsset[] = []
  for (const file of files) {
    const { hash, duplicates } = await imageDuplicates(file)
    fresh.push({ key: uuid(), file, name: cleanFilename(file.name), hash, duplicates })
  }
  const all = [...already, ...fresh]
  const dup = batchDuplicates(all.map((p) => p.hash))
  return fresh.map((p, i) => {
    const d = dup[already.length + i]
    return d >= 0 ? { ...p, sameAs: all[d].key } : p
  })
}

/** Blocking problem of a pending upload, or null when it can be created. */
export function pendingBlocker(p: PendingAsset): string | null {
  if (!p.name.trim()) return 'Manca il nome.'
  if (p.sameAs) return 'Immagine uguale a un altro file in questa lista.'
  if (p.duplicates.length && !p.keepAnyway) return 'Immagine già presente nel catalogo: scegli se usare quella esistente.'
  return null
}

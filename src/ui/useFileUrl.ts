import { useEffect, useState } from 'react'
import { db } from '@/db/db'
import type { UUID } from '@/db/types'

/**
 * Object URL for a stored file (IndexedDB `files` table).
 * The URL is revoked on unmount / id change — never create blob URLs by hand in components.
 */
export function useFileUrl(fileId: UUID | undefined | null): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!fileId) {
      setUrl(undefined)
      return
    }
    let revoked = false
    let created: string | undefined
    db.files.get(fileId).then((f) => {
      if (revoked || !f) return
      created = URL.createObjectURL(f.blob)
      setUrl(created)
    })
    return () => {
      revoked = true
      if (created) URL.revokeObjectURL(created)
    }
  }, [fileId])
  return url
}

/** Object URL for an in-memory Blob, revoked automatically. */
export function useBlobUrl(blob: Blob | undefined | null): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) {
      setUrl(undefined)
      return
    }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

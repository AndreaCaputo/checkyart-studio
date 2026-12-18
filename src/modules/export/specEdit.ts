/** Pure helpers for the export formats editor. */
import type { ExportFormatPreset } from '@/db/types'

export const MAX_EXPORT_SIDE = 4096

/** Parse "112, 56 28" → [112, 56, 28]; drops invalid/out-of-range values. */
export function parseSizeList(input: string): number[] {
  return input
    .split(/[\s,;/]+/)
    .map((t) => t.replace(/px$/i, ''))
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_EXPORT_SIDE)
}

export function sameSpec(a?: ExportFormatPreset, b?: ExportFormatPreset): boolean {
  if (!a || !b) return a === b
  return (
    a.platform === b.platform &&
    a.assetType === b.assetType &&
    (a.maxFileKB ?? 0) === (b.maxFileKB ?? 0) &&
    a.sizes.length === b.sizes.length &&
    a.sizes.every((s, i) => s.width === b.sizes[i].width && s.height === b.sizes[i].height)
  )
}

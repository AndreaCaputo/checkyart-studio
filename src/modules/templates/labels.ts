/** Pure helpers for template texts and manual cell lists. */
import { assetTypeFromText, isNativeType, type AssetType, type OrderItem } from '@/db/types'
import type { CellInput } from './layout'

export const ASSET_TYPE_OPTIONS = ['Custom Emotes', 'YCH Emotes', 'Sub Badges', 'Bit Badges', 'Emotes', 'Badges', 'Illustrations', 'Twitch Assets', 'Assets']

/** Template "asset type" text for an order cart (may mix emotes and badges / YCH and custom). */
export function assetTypeForItems(items: Pick<OrderItem, 'assetType' | 'kind'>[]): string {
  if (!items.length) return 'Custom Emotes'
  const type = items.every((i) => i.assetType === items[0].assetType) ? items[0].assetType : undefined
  if (type === 'illustration') return 'Illustrations'
  if (type === 'twitch') return 'Twitch Assets'
  if (type === 'other') return 'Assets'
  // Mixed cart: name the emotes and badges present, whose sizes go in the header, then the rest.
  const sized = items.filter((i) => !isNativeType(i.assetType))
  if (!sized.length) return 'Assets'
  if (sized.length < items.length) {
    const kinds = [sized.some((i) => i.assetType === 'emote') && 'Emotes', sized.some((i) => i.assetType === 'badge') && 'Badges'].filter(Boolean)
    return `${kinds.join(', ')} & Assets`
  }
  const badges = items.filter((i) => i.assetType === 'badge').length
  if (badges === items.length) return 'Sub Badges'
  if (badges) return 'Emotes & Badges'
  if (items.every((i) => i.kind === 'ych')) return 'YCH Emotes'
  return items.every((i) => i.kind === 'custom') ? 'Custom Emotes' : 'Emotes'
}

/** Kinds with platform sizes named by an asset type text: "Emotes & Badges" → both, "Illustrations" → none. */
export function assetKinds(assetType: string): ('emote' | 'badge')[] {
  const badge = /badge/i.test(assetType)
  const emote = /emote|emoji/i.test(assetType)
  if (badge && emote) return ['emote', 'badge']
  const type = assetTypeFromText(assetType)
  return isNativeType(type) ? [] : [type]
}

/** Kind of the manual cells: 'badge' when the text mentions badges, a native type when it names one, else 'emote'. */
export const assetKind = assetTypeFromText

/** "7 Custom Emotes", "1 Custom Emote". */
export function assetCountLabel(n: number, assetType: string): string {
  const t = assetType.trim() || 'Assets'
  return `${n} ${n === 1 ? t.replace(/s$/i, '') : t}`
}

/** Default code/name for manual cell i (0-based): E01 / "Emote 1", B01 / "Badge 1", A01 / "Asset 1". */
export function defaultCell(i: number, kind: AssetType = 'emote'): CellInput {
  const name = kind === 'badge' ? 'Badge' : isNativeType(kind) ? 'Asset' : 'Emote'
  return { code: `${name[0]}${String(i + 1).padStart(2, '0')}`, name: `${name} ${i + 1}` }
}

/** Grow/shrink the manual cell list to n, keeping already edited entries. */
export function resizeCells(cells: CellInput[], n: number, kind: AssetType = 'emote'): CellInput[] {
  const count = Math.max(0, Math.floor(n))
  if (count <= cells.length) return cells.slice(0, count)
  return [...cells, ...Array.from({ length: count - cells.length }, (_, k) => defaultCell(cells.length + k, kind))]
}

/** Safe file name chunk ("Mia Rossi!" → "Mia_Rossi"). */
export function fileSafe(s: string): string {
  return s.trim().replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '') || 'Client'
}

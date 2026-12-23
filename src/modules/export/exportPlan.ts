/**
 * Pure planning of an export: which files, with which names, in which ZIP folders.
 *
 * ZIP layout:
 *   <Client>_Commission/Twitch/LunaVtuber_Eating_112.png
 *   <Client>_Commission/Discord/LunaVtuber_Eating_128.png
 *   <Client>_Commission/YouTube/…
 *   <Client>_Commission/Preview/LunaVtuber_Eating_1024.png   (masters, large previews)
 *   <Client>_Commission/Illustrations/LunaVtuber_Portrait.png   (original size, once,
 *   whatever the platforms; same for Twitch Assets/ and Assets/)
 *
 * Naming choice: files inside platform folders use the FULL pattern name (with client),
 * the same name the single-file download uses, so files stay identifiable once moved
 * out of the folder. For badges the {size} token is left empty when the platform has a
 * single size (LunaVtuber_Badge_Level1.png for Discord role icons), while emotes always
 * carry their size (LunaVtuber_Eating_128.png) as in the spec example.
 */
import type { ExportFormatPreset, ExportSize, NativeAssetType, Order, Platform, SliceItem } from '@/db/types'
import { NATIVE_ASSET_TYPES, PLATFORM_LABEL, isNativeType } from '@/db/types'
import { TWITCH_PANEL_WIDTH } from './platformSpecs'
import { NameDeduper, cleanToken, defaultTier, formatIndex, renderPattern, sanitizeFileName, type NamingSettings } from './naming'

export interface PlannedFile {
  /** Stable key for React lists. */
  key: string
  /** native = illustration / Twitch asset: outside the platforms, never squared. */
  kind: 'asset' | 'preview' | 'native'
  platform?: Platform
  assetType: SliceItem['assetType']
  item: SliceItem
  /** Native files: 0 until generated (the master's own size; the height for a Twitch panel). */
  size: ExportSize
  fileName: string
  zipPath: string
  maxFileKB?: number
}

export type PlatformAssetType = 'emote' | 'badge'

export interface PlatformSummary {
  platform: Platform
  rows: { assetType: PlatformAssetType; assets: number; sizes: string[]; files: number; maxFileKB?: number }[]
  total: number
  /** Asset types present in the set but with no spec for this platform. */
  missing: PlatformAssetType[]
}

export function commissionFolder(clientName: string): string {
  return sanitizeFileName(`${cleanToken(clientName) || 'Client'}_Commission`, 'Commission')
}

/** Folder of the ready-made packages, copied as they are. */
export const extrasRoot = (clientName: string) => `${commissionFolder(clientName)}/Extras/`

export function buildZipPath(clientName: string, folder: Platform | 'preview', fileName: string): string {
  const sub = folder === 'preview' ? 'Preview' : PLATFORM_LABEL[folder]
  return `${commissionFolder(clientName)}/${sub}/${fileName}`
}

/** ZIP folders of the native types. Not platforms: "Twitch Assets" is not the "Twitch" folder. */
const NATIVE_FOLDER: Record<NativeAssetType, string> = { illustration: 'Illustrations', twitch: 'Twitch Assets', other: 'Assets' }

/** Tier for each badge: item.tier or Level<n> (n = position among badges by cell order). */
export function badgeTiers(items: SliceItem[]): Map<number, string> {
  const badges = items.filter((i) => i.assetType === 'badge').sort((a, b) => a.cellIndex - b.cellIndex)
  return new Map(badges.map((b, i) => [b.cellIndex, cleanToken(b.tier) || defaultTier(i + 1)]))
}

function sortedItems(items: SliceItem[]) {
  return [...items].sort((a, b) => a.cellIndex - b.cellIndex)
}

export function summarize(items: SliceItem[], platforms: Platform[], specs: ExportFormatPreset[]): PlatformSummary[] {
  const types = (['emote', 'badge'] as const).filter((t) => items.some((i) => i.assetType === t))
  return platforms.map((platform) => {
    const rows: PlatformSummary['rows'] = []
    const missing: PlatformAssetType[] = []
    for (const t of types) {
      const spec = specs.find((s) => s.platform === platform && s.assetType === t)
      const assets = items.filter((i) => i.assetType === t).length
      if (!spec || !spec.sizes.length) {
        missing.push(t)
        continue
      }
      rows.push({ assetType: t, assets, sizes: spec.sizes.map((s) => s.label), files: assets * spec.sizes.length, maxFileKB: spec.maxFileKB })
    }
    return { platform, rows, missing, total: rows.reduce((a, r) => a + r.files, 0) }
  })
}

/** Files exported at their own size, one per asset, whatever the platforms. */
export function summarizeNative(items: SliceItem[]): { assetType: NativeAssetType; files: number }[] {
  return NATIVE_ASSET_TYPES.map((assetType) => ({ assetType, files: items.filter((i) => i.assetType === assetType).length })).filter((r) => r.files)
}

/** Slices cut as square emotes before 3.1 although their order line is an illustration / Twitch asset. */
export function outdatedSlices(items: SliceItem[], order?: Pick<Order, 'items'> | null): SliceItem[] {
  return items.filter((s) => {
    const line = s.itemId ? order?.items.find((l) => l.id === s.itemId) : undefined
    return !!line && isNativeType(line.assetType) && !isNativeType(s.assetType)
  })
}

export interface PlanInput {
  clientName: string
  masterSize: number
  items: SliceItem[]
  platforms: Platform[]
  specs: ExportFormatPreset[]
  naming: NamingSettings
}

export function planExport({ clientName, masterSize, items, platforms, specs, naming }: PlanInput): PlannedFile[] {
  const dedupe = new NameDeduper()
  const tiers = badgeTiers(items)
  const ordered = sortedItems(items)
  const out: PlannedFile[] = []

  const values = (item: SliceItem, idx: number, size: string, platform: string) => ({
    client: clientName,
    name: item.name || item.code,
    code: item.code,
    size,
    platform,
    tier: item.assetType === 'badge' ? tiers.get(item.cellIndex) : '',
    index: formatIndex(idx + 1),
  })

  for (const platform of platforms) {
    for (const assetType of ['emote', 'badge'] as const) {
      const spec = specs.find((s) => s.platform === platform && s.assetType === assetType)
      if (!spec) continue
      const group = ordered.filter((i) => i.assetType === assetType)
      const single = spec.sizes.length === 1
      for (const item of group) {
        const idx = ordered.indexOf(item)
        for (const size of spec.sizes) {
          const base = assetType === 'badge' ? naming.badge : naming.emote
          // Multi-size platforms always need the size in the name, even if the pattern omits it.
          const pattern = !single && !base.includes('{size}') ? `${base}_{size}` : base
          const sizeToken = assetType === 'badge' && single ? '' : size.label
          const fileName = `${renderPattern(pattern, values(item, idx, sizeToken, PLATFORM_LABEL[platform]))}.png`
          const zipPath = dedupe.take(buildZipPath(clientName, platform, fileName))
          out.push({
            key: `${platform}:${item.cellIndex}:${size.label}`,
            kind: 'asset',
            platform,
            assetType,
            item,
            size,
            fileName: zipPath.slice(zipPath.lastIndexOf('/') + 1),
            zipPath,
            maxFileKB: spec.maxFileKB,
          })
        }
      }
    }
  }

  for (const assetType of NATIVE_ASSET_TYPES) {
    for (const item of ordered.filter((i) => i.assetType === assetType)) {
      const panel = assetType === 'twitch' && item.panel
      const fileName = `${renderPattern(naming.emote, values(item, ordered.indexOf(item), '', ''))}.png`
      const zipPath = dedupe.take(`${commissionFolder(clientName)}/${NATIVE_FOLDER[assetType]}/${fileName}`)
      out.push({
        key: `native:${item.cellIndex}`,
        kind: 'native',
        assetType,
        item,
        size: panel ? { label: String(TWITCH_PANEL_WIDTH), width: TWITCH_PANEL_WIDTH, height: 0 } : { label: '', width: 0, height: 0 },
        fileName: zipPath.slice(zipPath.lastIndexOf('/') + 1),
        zipPath,
      })
    }
  }

  // Masters as large previews (native files are already the master).
  const master: ExportSize = { label: String(masterSize), width: masterSize, height: masterSize }
  for (const item of ordered.filter((i) => !isNativeType(i.assetType))) {
    const idx = ordered.indexOf(item)
    const pattern = item.assetType === 'badge' ? naming.badge : naming.emote
    const fileName = `${renderPattern(pattern, values(item, idx, master.label, 'Preview'))}.png`
    const zipPath = dedupe.take(buildZipPath(clientName, 'preview', fileName))
    out.push({
      key: `preview:${item.cellIndex}`,
      kind: 'preview',
      assetType: item.assetType,
      item,
      size: master,
      fileName: zipPath.slice(zipPath.lastIndexOf('/') + 1),
      zipPath,
    })
  }
  return out
}

/** "Luna_Commission_2026-12-18.zip" */
export function zipFileName(clientName: string, date = new Date()): string {
  const d = date.toISOString().slice(0, 10)
  return `${commissionFolder(clientName)}_${d}.zip`
}

/** Strict "under N KB" check. */
export function exceedsLimit(bytes: number, maxFileKB?: number): boolean {
  return maxFileKB !== undefined && maxFileKB > 0 && bytes >= maxFileKB * 1024
}

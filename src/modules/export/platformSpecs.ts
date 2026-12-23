/**
 * Platform export specs. Defaults here; the artist can edit them (stored as
 * `presets` of kind 'export', which override these defaults by platform+assetType).
 *
 * PUBLIC API (used by templates/slicer/preview — keep signatures stable):
 *   DEFAULT_EXPORT_SPECS, getExportSpecs(), specFor(), formatsLabel()
 *
 * Sources (verified 2026-12-18):
 * - Twitch emotes 112/56/28 and subscriber badges 72/36/18: Twitch API reference
 *   https://dev.twitch.tv/docs/api/reference/chat — Get Channel Emotes (url_1x 28px,
 *   url_2x 56px, url_4x 112px) and Get Channel Chat Badges (image_url_1x 18px,
 *   2x 36px, 4x 72px). Twitch's max upload size is not set here: help.twitch.tv could
 *   not be read and third-party guides disagree (1 MB / 512 KB / 25 KB).
 * - Discord custom emoji: 128×128 recommended (Discord blog "Beginner's guide to custom
 *   emojis"; shown at 32px), max 256 KB (support.discord.com article 360036479811, as indexed).
 * - Discord has no "badges": the badge slot maps to Role Icons, 64×64, max 256 KB
 *   (support.discord.com article 4409571023639 "Custom Role Icons FAQ").
 * - YouTube memberships (https://support.google.com/youtube/answer/7544492):
 *   custom emoji 48×48 preferred (up to 480×480), under 1 MB; loyalty badges minimum
 *   32×32 (shown at 14–16px), under 1 MB.
 * - Twitch info panels: images up to 320 px wide (help.twitch.tv "How to Edit Info Panels" and
 *   "A Tour of Your Channel Page", as indexed on 2026-12-23: the pages could not be opened).
 *   Those articles disagree on height (300 / 600 px) and weight (2.9 / 1 MB), so no limit is set.
 *   The 318 px of dev.twitch.tv is for Panel Extensions, not for images. Not editable.
 * All other values stay editable in Settings (ExportFormatsManager).
 */
import { db } from '@/db/db'
import { t } from '@/i18n'
import type { ExportFormatPreset, ExportSize, NativeAssetType, Platform } from '@/db/types'

const sq = (n: number): ExportSize => ({ label: String(n), width: n, height: n })

export const DEFAULT_EXPORT_SPECS: ExportFormatPreset[] = [
  { platform: 'twitch', assetType: 'emote', sizes: [sq(112), sq(56), sq(28)] },
  { platform: 'twitch', assetType: 'badge', sizes: [sq(72), sq(36), sq(18)] },
  { platform: 'discord', assetType: 'emote', sizes: [sq(128)], maxFileKB: 256 },
  { platform: 'discord', assetType: 'badge', sizes: [sq(64)], maxFileKB: 256 },
  { platform: 'youtube', assetType: 'emote', sizes: [sq(48)], maxFileKB: 1024 },
  { platform: 'youtube', assetType: 'badge', sizes: [sq(32)], maxFileKB: 1024 },
]

/** Width of a Twitch info panel image. */
export const TWITCH_PANEL_WIDTH = 320

/** Stable key of a spec (one preset per key). */
export const specKey = (s: Pick<ExportFormatPreset, 'platform' | 'assetType'>) => `${s.platform}:${s.assetType}`

/** Square size helper (label = side in px). */
export const squareSize = sq

/** Human label of an asset type for the UI. */
export const ASSET_TYPE_LABEL: Record<ExportFormatPreset['assetType'], string> = {
  get emote() {
    return t('export.assetType.emote')
  },
  get badge() {
    return t('export.assetType.badge')
  },
  get other() {
    return t('export.assetType.other')
  },
}

/** Human label of the types exported at their own size. */
export const nativeTypeLabel = (type: NativeAssetType): string => t(`export.native.${type}`)

/** Platform-specific name of the badge slot (Discord → Role Icons, YouTube → Loyalty Badges). */
export function assetTypeLabel(platform: Platform, assetType: ExportFormatPreset['assetType']): string {
  if (assetType === 'badge') {
    if (platform === 'discord') return t('export.assetType.roleIcons')
    if (platform === 'youtube') return t('export.assetType.loyaltyBadges')
    return t('export.assetType.subBadges')
  }
  if (assetType === 'emote' && platform !== 'twitch') return t('export.assetType.customEmoji')
  return ASSET_TYPE_LABEL[assetType]
}

/** Effective specs = defaults overridden by user export presets. */
export async function getExportSpecs(): Promise<ExportFormatPreset[]> {
  const custom = (await db.presets.where('kind').equals('export').toArray()).map((p) => p.data as ExportFormatPreset)
  const map = new Map(DEFAULT_EXPORT_SPECS.map((s) => [specKey(s), s]))
  for (const c of custom) map.set(specKey(c), c)
  return [...map.values()]
}

export function specFor(
  specs: ExportFormatPreset[],
  platform: Platform,
  assetType: ExportFormatPreset['assetType'],
): ExportFormatPreset | undefined {
  return specs.find((s) => s.platform === platform && s.assetType === assetType)
}

/** Header text for templates, e.g. "EMOTES: 112 / 56 / 28 PX" (one line per platform when they differ). */
export function formatsLabel(
  specs: ExportFormatPreset[],
  platforms: Platform[],
  assetType: ExportFormatPreset['assetType'],
): string[] {
  const kind = assetType === 'badge' ? t('export.formatsLabel.badges') : t('export.formatsLabel.emotes')
  return platforms
    .map((p) => specFor(specs, p, assetType))
    .filter((s): s is ExportFormatPreset => !!s)
    .map((s) =>
      t('export.formatsLabel.line', {
        prefix: platforms.length > 1 ? s.platform.toUpperCase() + ' ' : '',
        kind,
        sizes: s.sizes.map((z) => z.label).join(' / '),
      }),
    )
}

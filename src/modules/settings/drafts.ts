/**
 * Settings that wait for "Save changes". Every hook keeps the stored value and the edited one at
 * page level, so edits survive when their tab or panel is closed, and one bar saves them all.
 */
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { t } from '@/i18n'
import { db } from '@/db/db'
import { getCodePrefixes, setCodePrefixes } from '@/db/codes'
import { presetsRepo } from '@/db/repos'
import { getArtistProfile, getPricingRules, setArtistProfile, setPricingRules } from '@/db/settings'
import { PLATFORM_LABEL, type ArtistProfile, type CodePrefixes, type ExportFormatPreset, type Platform, type PricingRules } from '@/db/types'
import { DEFAULT_EXPORT_SPECS, assetTypeLabel, specKey, squareSize } from '@/modules/export/platformSpecs'
import { sameSpec } from '@/modules/export/specEdit'
import { cleanLinks, cleanSections, validateCodes, validatePricing, validateProfile } from './profileLogic'

export interface Draft {
  dirty: boolean
  /** Error message, or null when it can be saved. */
  check: () => Promise<string | null>
  save: () => Promise<void>
  reset: () => void
}

/**
 * A language switch mounts every page again (see App.tsx). Unsaved edits are left here just
 * before it and picked up by the new page, which then empties it.
 */
interface Carried {
  profile?: ArtistProfile
  pricing?: PricingRules
  codes?: CodePrefixes
  formats?: Record<string, FormatEdit>
}
let carried: Carried = {}
export const carryDrafts = (d: Carried) => {
  carried = d
}

/** Stored value + edited copy. */
function useStored<T>(read: () => Promise<T>, edited: T | undefined) {
  const [start] = useState(edited)
  const [saved, setSaved] = useState<T | null>(null)
  const [value, setValue] = useState<T | null>(null)
  const put = (v: T) => {
    setSaved(v)
    setValue(v)
  }
  useEffect(() => {
    void read().then((v) => {
      setSaved(v)
      setValue(start ?? v)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return { value, setValue, put, dirty: JSON.stringify(value) !== JSON.stringify(saved), reset: () => setValue(saved) }
}

export function useProfileDraft() {
  const s = useStored<ArtistProfile>(getArtistProfile, carried.profile)
  const draft: Draft = {
    dirty: s.dirty,
    reset: s.reset,
    check: async () => (s.value && Object.keys(validateProfile(s.value)).length ? t('settings.profile.checkFields') : null),
    save: async () => {
      if (!s.value) return
      // Studio status is edited from the top bar: keep the latest stored value.
      // Photo and banner are saved as soon as they are chosen: same rule.
      const { studioStatus, avatarFileId, bannerFileId, bannerY, aboutFileId } = await getArtistProfile()
      const p = s.value
      const value = { ...p, name: p.name.trim(), bio: p.bio.trim(), links: cleanLinks(p.links), email: p.email?.trim() || undefined, studioStatus, avatarFileId, bannerFileId, bannerY, aboutFileId, about: cleanSections(p.about), terms: cleanSections(p.terms) }
      await setArtistProfile(value)
      s.put(value)
    },
  }
  return { value: s.value, set: s.setValue, draft }
}

export function usePricingDraft() {
  const s = useStored<PricingRules>(getPricingRules, carried.pricing)
  const draft: Draft = {
    dirty: s.dirty,
    reset: s.reset,
    check: async () => s.value && validatePricing(s.value),
    save: async () => {
      if (!s.value) return
      await setPricingRules(s.value)
      s.put(s.value)
    },
  }
  return { value: s.value, set: s.setValue, draft }
}

export function useCodesDraft() {
  const s = useStored<CodePrefixes>(getCodePrefixes, carried.codes)
  const draft: Draft = {
    dirty: s.dirty,
    reset: s.reset,
    check: async () => s.value && validateCodes(s.value, await db.services.toArray()),
    save: async () => {
      if (!s.value) return
      await setCodePrefixes(s.value)
      s.put(s.value)
    },
  }
  return { value: s.value, set: s.setValue, draft }
}

export type EditableType = 'emote' | 'badge'
export interface FormatEdit {
  sizes: number[]
  maxKB: string
}
export interface FormatView extends FormatEdit {
  error?: string
  isDefault: boolean
}

const defaultSpec = (platform: Platform, assetType: EditableType) => DEFAULT_EXPORT_SPECS.find((s) => s.platform === platform && s.assetType === assetType)!
const toEdit = (s: ExportFormatPreset): FormatEdit => ({ sizes: s.sizes.map((x) => x.width), maxKB: s.maxFileKB ? String(s.maxFileKB) : '' })
const maxError = (e: FormatEdit) => {
  const n = Number(e.maxKB)
  return e.maxKB.trim() && (!Number.isInteger(n) || n <= 0) ? t('export.formats.intError') : undefined
}
const toSpec = (platform: Platform, assetType: EditableType, e: FormatEdit): ExportFormatPreset => ({
  platform,
  assetType,
  sizes: e.sizes.map(squareSize),
  ...(e.maxKB.trim() ? { maxFileKB: Number(e.maxKB) } : {}),
})

/** Export formats: stored as presets of kind 'export', only when they differ from the defaults. */
export function useFormatsDraft() {
  const presets = useLiveQuery(() => db.presets.where('kind').equals('export').toArray(), [])
  const [edits, setEdits] = useState<Record<string, FormatEdit>>(carried.formats ?? {})
  const [platform, setPlatform] = useState<Platform | null>(null)

  const stored = (p: Platform, a: EditableType) => (presets ?? []).filter((x) => specKey(x.data as ExportFormatPreset) === specKey({ platform: p, assetType: a }))
  const current = (p: Platform, a: EditableType) => (stored(p, a).at(-1)?.data as ExportFormatPreset | undefined) ?? defaultSpec(p, a)
  const changed = DEFAULT_EXPORT_SPECS.flatMap((d) => {
    const a = d.assetType as EditableType
    const e = edits[specKey(d)]
    return e && (maxError(e) || !sameSpec(toSpec(d.platform, a, e), current(d.platform, a))) ? [{ platform: d.platform, assetType: a, edit: e }] : []
  })

  const view = (p: Platform, a: EditableType): FormatView => {
    const e = edits[specKey({ platform: p, assetType: a })] ?? toEdit(current(p, a))
    const error = maxError(e)
    return { ...e, error, isDefault: !error && sameSpec(toSpec(p, a, e), defaultSpec(p, a)) }
  }
  const set = (p: Platform, a: EditableType, patch: Partial<FormatEdit>) =>
    setEdits((all) => {
      const k = specKey({ platform: p, assetType: a })
      return { ...all, [k]: { ...(all[k] ?? toEdit(current(p, a))), ...patch } }
    })

  const draft: Draft = {
    dirty: changed.length > 0,
    reset: () => setEdits({}),
    check: async () => {
      const bad = changed.find((c) => maxError(c.edit))
      if (!bad) return null
      setPlatform(bad.platform)
      return `${PLATFORM_LABEL[bad.platform]}, ${t('export.formats.maxSize')}: ${maxError(bad.edit)}`
    },
    save: async () => {
      for (const { platform: p, assetType: a, edit } of changed) {
        const data = toSpec(p, a, edit)
        const ids = stored(p, a).map((x) => x.id)
        const back = sameSpec(data, defaultSpec(p, a))
        const name = `${PLATFORM_LABEL[p]} ${assetTypeLabel(p, a)}`
        if (!back && ids[0]) await presetsRepo.update(ids[0], { data, name })
        else if (!back) await presetsRepo.create({ kind: 'export', name, builtIn: false, data })
        for (const id of back ? ids : ids.slice(1)) await presetsRepo.remove(id)
      }
      setEdits({})
    },
  }
  return {
    ready: !!presets,
    edits,
    platform,
    setPlatform,
    view,
    set,
    reset: (p: Platform, a: EditableType) => set(p, a, toEdit(defaultSpec(p, a))),
    isChanged: (p: Platform) => changed.some((c) => c.platform === p),
    draft,
  }
}
export type FormatsDraft = ReturnType<typeof useFormatsDraft>

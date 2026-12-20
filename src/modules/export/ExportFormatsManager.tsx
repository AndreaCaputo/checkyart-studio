import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, RotateCcw, Save, X } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { presetsRepo } from '@/db/repos'
import { PLATFORMS, PLATFORM_LABEL, type ExportFormatPreset, type Platform } from '@/db/types'
import { Button } from '@/ui/Button'
import { Input } from '@/ui/Field'
import { Tag } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { DEFAULT_EXPORT_SPECS, assetTypeLabel, specKey, squareSize } from './platformSpecs'
import { parseSizeList, sameSpec } from './specEdit'

const PLATFORM_TONE: Record<Platform, string> = {
  twitch: 'bg-lavender text-deep-purple',
  discord: 'bg-sky text-sky-ink',
  youtube: 'bg-rose text-rose-ink',
}

/**
 * Settings panel: edit per platform / asset type the export sizes and max file size.
 * Saved as presets of kind 'export' (one per platform+assetType), "Reset to default" removes it.
 */
export function ExportFormatsManager() {
  const { t } = useT()
  const presets = useLiveQuery(() => db.presets.where('kind').equals('export').toArray(), [])
  if (!presets) return null
  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-soft">
        {t('export.formats.intro')}
      </p>
      {PLATFORMS.map((platform) => (
        <div key={platform} className="rounded-3xl border border-line bg-surface p-4 grid gap-3">
          <span className={`justify-self-start rounded-full px-3 py-1 text-sm font-semibold ${PLATFORM_TONE[platform]}`}>{PLATFORM_LABEL[platform]}</span>
          <div className="grid gap-3 md:grid-cols-2">
            {(['emote', 'badge'] as const).map((assetType) => {
              const def = DEFAULT_EXPORT_SPECS.find((s) => s.platform === platform && s.assetType === assetType)
              const custom = presets.filter((p) => specKey(p.data as ExportFormatPreset) === specKey({ platform, assetType }))
              return (
                <SpecEditor
                  key={assetType}
                  platform={platform}
                  assetType={assetType}
                  defaults={def}
                  current={(custom.at(-1)?.data as ExportFormatPreset | undefined) ?? def}
                  presetIds={custom.map((c) => c.id)}
                />
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

function SpecEditor({
  platform,
  assetType,
  defaults,
  current,
  presetIds,
}: {
  platform: Platform
  assetType: 'emote' | 'badge'
  defaults?: ExportFormatPreset
  current?: ExportFormatPreset
  presetIds: string[]
}) {
  const { t } = useT()
  const toast = useToast()
  const [sizes, setSizes] = useState<number[]>(current?.sizes.map((s) => s.width) ?? [])
  const [maxKB, setMaxKB] = useState(current?.maxFileKB ? String(current.maxFileKB) : '')
  const [newSize, setNewSize] = useState('')
  const currentSig = JSON.stringify(current ?? null)
  useEffect(() => {
    setSizes(current?.sizes.map((s) => s.width) ?? [])
    setMaxKB(current?.maxFileKB ? String(current.maxFileKB) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSig])

  const maxNum = maxKB.trim() ? Number(maxKB) : undefined
  const maxError = maxNum !== undefined && (!Number.isInteger(maxNum) || maxNum <= 0) ? t('export.formats.intError') : undefined
  const draft: ExportFormatPreset = { platform, assetType, sizes: sizes.map(squareSize), ...(maxNum ? { maxFileKB: maxNum } : {}) }
  const dirty = !sameSpec(draft, current)
  const isCustom = presetIds.length > 0

  const addSize = () => {
    const parsed = parseSizeList(newSize)
    if (!parsed.length) return toast(t('export.formats.invalidSize'), 'error')
    setSizes((s) => [...new Set([...s, ...parsed])].sort((a, b) => b - a))
    setNewSize('')
  }

  async function save() {
    const label = `${PLATFORM_LABEL[platform]} ${assetTypeLabel(platform, assetType)}`
    const [first, ...extra] = presetIds
    if (first) await presetsRepo.update(first, { data: draft, name: label })
    else await presetsRepo.create({ kind: 'export', name: label, builtIn: false, data: draft })
    for (const id of extra) await presetsRepo.remove(id)
    toast(t('export.formats.saved', { label }))
  }

  async function reset() {
    for (const id of presetIds) await presetsRepo.remove(id)
    setSizes(defaults?.sizes.map((s) => s.width) ?? [])
    setMaxKB(defaults?.maxFileKB ? String(defaults.maxFileKB) : '')
    toast(t('export.formats.restored'))
  }

  return (
    <div className="rounded-2xl bg-canvas p-3.5 grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">{assetTypeLabel(platform, assetType)}</span>
        {isCustom ? <Tag tone="butter">{t('export.formats.custom')}</Tag> : <Tag tone="plain">{t('export.formats.default')}</Tag>}
      </div>
      <div className="flex flex-wrap gap-1.5 min-h-11 items-center">
        {sizes.length === 0 && <span className="text-xs text-ink-soft">{t('export.formats.none')}</span>}
        {sizes.map((s) => (
          <span key={s} className="inline-flex items-center gap-1 rounded-full bg-surface border border-line pl-3 pr-0 h-11 text-sm font-semibold tabular-nums">
            {s}px
            <button
              type="button"
              className="grid place-items-center size-11 -my-1 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink"
              aria-label={t('export.formats.removeSize', { size: s })}
              onClick={() => setSizes((cur) => cur.filter((x) => x !== s))}
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Input
          inputMode="numeric"
          placeholder={t('export.formats.addPlaceholder')}
          value={newSize}
          onChange={(e) => setNewSize(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addSize()}
          aria-label={t('export.formats.newSizeLabel')}
        />
        <Button variant="secondary" icon={<Plus className="size-4" />} onClick={addSize} aria-label={t('export.formats.addSize')} />
      </div>
      <label className="grid gap-1 text-sm">
        <span className="font-semibold">{t('export.formats.maxSize')}</span>
        <Input inputMode="numeric" placeholder={t('export.formats.noLimit')} value={maxKB} onChange={(e) => setMaxKB(e.target.value)} />
        {maxError ? <span className="text-xs text-rose-ink">{maxError}</span> : <span className="text-xs text-ink-soft">{t('export.formats.maxHint')}</span>}
      </label>
      <div className="flex flex-wrap gap-2">
        <Button icon={<Save className="size-4" />} disabled={!dirty || !!maxError} onClick={save}>
          {t('export.formats.save')}
        </Button>
        <Button variant="ghost" icon={<RotateCcw className="size-4" />} disabled={!isCustom} onClick={reset}>
          {t('export.formats.reset')}
        </Button>
      </div>
    </div>
  )
}

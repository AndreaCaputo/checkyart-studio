import { useState } from 'react'
import { ChevronDown, Plus, RotateCcw, X } from 'lucide-react'
import { useT } from '@/i18n'
import { PLATFORMS, PLATFORM_LABEL, type Platform } from '@/db/types'
import { Button } from '@/ui/Button'
import { Input } from '@/ui/Field'
import { Tag } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import type { EditableType, FormatEdit, FormatView, FormatsDraft } from '@/modules/settings/drafts'
import { assetTypeLabel } from './platformSpecs'
import { parseSizeList } from './specEdit'

const PLATFORM_TONE: Record<Platform, string> = {
  twitch: 'bg-lavender text-deep-purple',
  discord: 'bg-sky text-sky-ink',
  youtube: 'bg-rose text-rose-ink',
}
const TYPES: EditableType[] = ['emote', 'badge']

/** Settings panel: one button per platform opens its sizes. The page's "Save changes" stores them. */
export function ExportFormatsManager({ formats }: { formats: FormatsDraft }) {
  const { t } = useT()
  const { platform, setPlatform } = formats
  if (!formats.ready) return null
  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-soft">{t('export.formats.intro')}</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {PLATFORMS.map((p) => {
          const on = p === platform
          return (
            <button
              key={p}
              type="button"
              aria-expanded={on}
              onClick={() => setPlatform(on ? null : p)}
              className={`flex min-h-14 items-center gap-2 rounded-2xl border-2 px-3 text-left transition-colors ${on ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'}`}
            >
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${PLATFORM_TONE[p]}`}>{PLATFORM_LABEL[p]}</span>
              {formats.isChanged(p) && <span className="size-2 rounded-full bg-deep-purple" role="img" aria-label={t('settings.save.unsaved')} />}
              <ChevronDown className={`ml-auto size-4 text-ink-soft transition-transform ${on ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          )
        })}
      </div>
      {platform && (
        <div className="grid gap-3 md:grid-cols-2">
          {TYPES.map((a) => (
            <SpecEditor
              key={`${platform}:${a}`}
              title={assetTypeLabel(platform, a)}
              value={formats.view(platform, a)}
              onChange={(patch) => formats.set(platform, a, patch)}
              onReset={() => formats.reset(platform, a)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function SpecEditor({ title, value: v, onChange, onReset }: { title: string; value: FormatView; onChange: (p: Partial<FormatEdit>) => void; onReset: () => void }) {
  const { t } = useT()
  const toast = useToast()
  const [newSize, setNewSize] = useState('')

  const addSize = () => {
    const parsed = parseSizeList(newSize)
    if (!parsed.length) return toast(t('export.formats.invalidSize'), 'error')
    onChange({ sizes: [...new Set([...v.sizes, ...parsed])].sort((a, b) => b - a) })
    setNewSize('')
  }

  return (
    <div className="grid content-start gap-3 rounded-2xl bg-canvas p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">{title}</span>
        {v.isDefault ? <Tag tone="plain">{t('export.formats.default')}</Tag> : <Tag tone="butter">{t('export.formats.custom')}</Tag>}
      </div>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5">
        {v.sizes.length === 0 && <span className="text-xs text-ink-soft">{t('export.formats.none')}</span>}
        {v.sizes.map((s) => (
          <span key={s} className="inline-flex h-11 items-center gap-1 rounded-full border border-line bg-surface pl-3 text-sm font-semibold tabular-nums">
            {s}px
            <button
              type="button"
              className="grid size-11 place-items-center rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink"
              aria-label={t('export.formats.removeSize', { size: s })}
              onClick={() => onChange({ sizes: v.sizes.filter((x) => x !== s) })}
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
        <Input inputMode="numeric" placeholder={t('export.formats.noLimit')} value={v.maxKB} onChange={(e) => onChange({ maxKB: e.target.value })} />
        {v.error ? <span className="text-xs text-rose-ink">{v.error}</span> : <span className="text-xs text-ink-soft">{t('export.formats.maxHint')}</span>}
      </label>
      {!v.isDefault && (
        <Button variant="ghost" className="justify-self-start" icon={<RotateCcw className="size-4" />} onClick={onReset}>
          {t('export.formats.reset')}
        </Button>
      )}
    </div>
  )
}

import { useLiveQuery } from 'dexie-react-hooks'
import { Check } from 'lucide-react'
import { useT } from '@/i18n'
import { ASSET_TYPE_LABEL, PLATFORM_LABEL } from '@/db/types'
import { getExportSpecs, assetTypeLabel } from '@/modules/export/platformSpecs'
import { platformOptions, togglePlatform } from './logic'
import type { StepProps } from './wizardTypes'

/** Step 3: only platforms that have a format for what is in the cart. */
export function StepPlatforms({ form, update }: StepProps) {
  const { t } = useT()
  const specs = useLiveQuery(() => getExportSpecs(), [])
  const options = specs ? platformOptions(form.items, specs) : []

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-xl font-semibold">{t('commissions.step.platforms')}</h2>
      <p className="text-sm text-ink-soft mb-5">
        {t('commissions.platforms.hint')}
      </p>
      {!form.items.length ? (
        <p className="text-sm text-ink-soft bg-canvas rounded-2xl p-4">{t('commissions.platforms.empty')}</p>
      ) : (
        <div className="grid md:grid-cols-3 gap-3">
          {options.map((o) => {
            const on = form.platforms.includes(o.platform)
            return (
              <button
                key={o.platform}
                type="button"
                aria-pressed={on}
                onClick={() => update((f) => ({ platforms: togglePlatform(f.platforms, o.platform) }))}
                className={`relative text-left rounded-2xl border-2 p-4 transition-colors ${
                  on ? 'border-deep-purple bg-lavender-light shadow-sm' : 'border-line bg-surface hover:border-soft-purple'
                }`}
              >
                <span className="flex items-center justify-between">
                  <span className="font-display text-lg font-semibold uppercase tracking-wide">{PLATFORM_LABEL[o.platform]}</span>
                  <span className={`grid place-items-center size-7 rounded-full border-2 ${on ? 'bg-deep-purple border-deep-purple text-on-accent' : 'border-line'}`}>
                    {on && <Check className="size-4" />}
                  </span>
                </span>
                <ul className="mt-3 grid gap-1.5">
                  {o.formats.map((f) => (
                    <li key={f.assetType} className="text-sm">
                      <span className="font-semibold">{assetTypeLabel(o.platform, f.assetType)}</span>
                      <span className="block text-ink-soft text-xs">
                        {f.sizes}
                        {f.maxFileKB ? t('commissions.platforms.max', { size: f.maxFileKB >= 1024 ? `${f.maxFileKB / 1024} MB` : `${f.maxFileKB} KB` }) : ''}
                      </span>
                    </li>
                  ))}
                </ul>
                <span className="sr-only">{o.formats.map((f) => ASSET_TYPE_LABEL[f.assetType]).join(', ')}</span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

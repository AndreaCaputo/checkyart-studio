import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, X } from 'lucide-react'
import { saveFile, deleteFiles } from '@/db/files'
import { useT } from '@/i18n'
import { getArtistProfile } from '@/db/settings'
import { PRIVACY_LABEL, RUSH_LABEL, type PrivacyOption, type RushLevel } from '@/db/types'
import { formatEUR, priceOrder, rushPctFor } from '@/lib/pricing'
import { daysRemaining, dueLabel, rushMismatch, tzOffsetLabel } from '@/lib/time'
import { Field, Input, Textarea } from '@/ui/Field'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { PaletteEditor } from './PaletteEditor'
import type { StepProps } from './wizardTypes'

/** Step 4: character (palette, references, notes) and commercial terms with live pricing. */
export function StepDetails({ form, update, orderId }: StepProps & { orderId?: string }) {
  const { t, tp } = useT()
  const toast = useToast()

  async function addRefs(files: File[]) {
    const ids: string[] = []
    for (const f of files) ids.push(await saveFile(f, 'reference', f.name))
    update((f) => ({ referenceFileIds: [...f.referenceFileIds, ...ids] }))
    toast(tp('commissions.details.refsAdded', ids.length))
  }
  async function removeRef(id: string) {
    update((f) => ({ referenceFileIds: f.referenceFileIds.filter((x) => x !== id) }))
    await deleteFiles([id])
  }

  return (
    <div className="grid 2xl:grid-cols-2 gap-5 items-start">
      <section className="card p-5 sm:p-6 grid gap-6">
        <div>
          <h2 className="text-xl font-semibold">{t('commissions.details.character')}</h2>
          <p className="text-sm text-ink-soft">{t('commissions.details.characterHint')}</p>
        </div>
        <PaletteEditor
          palette={form.palette}
          onChange={(p) => update((f) => ({ palette: typeof p === 'function' ? p(f.palette) : p }))}
          clientId={form.clientId}
          orderId={orderId}
          referenceFileIds={form.referenceFileIds}
        />
        <div>
          <h3 className="font-semibold mb-2">{t('commissions.reference')}</h3>
          <ImageDropzone multiple compact onFiles={addRefs} label={t('commissions.details.dropzone')} />
          {form.referenceFileIds.length > 0 && (
            <ul className="grid grid-cols-4 sm:grid-cols-6 gap-2 mt-3">
              {form.referenceFileIds.map((id) => (
                <li key={id} className="relative">
                  <Thumb fileId={id} className="w-full aspect-square" fit="cover" />
                  <button type="button" aria-label={t('commissions.details.removeRef')} onClick={() => removeRef(id)} className="absolute top-1 right-1 grid place-items-center size-8 rounded-full bg-surface/90 text-rose-ink shadow">
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Field label={t('commissions.details.notesLabel')}>
          <Textarea value={form.notes} onChange={(e) => update({ notes: e.target.value })} placeholder={t('commissions.details.notesPlaceholder')} />
        </Field>
      </section>

      <Terms form={form} update={update} />
    </div>
  )
}

const RUSH_LEVELS: RushLevel[] = ['standard', 'week', 'express']
const PRIVACY_OPTIONS: PrivacyOption[] = ['public', 'final_only', 'nda', 'other']

function Terms({ form, update }: StepProps) {
  const { t, tp } = useT()
  const profile = useLiveQuery(() => getArtistProfile(), [])
  const tz = form.deadline?.tz ?? profile?.timezone ?? 'UTC'
  const days = form.deadline ? daysRemaining(form.deadline) : undefined
  const warning = rushMismatch(form.rush, days)
  const price = priceOrder(form)
  const rules = form.pricingRules

  return (
    <section className="card p-5 sm:p-6 grid gap-6">
      <div>
        <h2 className="text-xl font-semibold">{t('commissions.terms.title')}</h2>
        <p className="text-sm text-ink-soft">{t('commissions.terms.hint')}</p>
      </div>

      {/* Deadline */}
      <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
        <Field label={t('commissions.deadline')} hint={t('commissions.terms.timezone', { tz, offset: tzOffsetLabel(tz) })}>
          <Input
            type="date"
            value={form.deadline?.date ?? ''}
            onChange={(e) => update({ deadline: e.target.value ? { date: e.target.value, tz } : undefined })}
          />
        </Field>
        {days !== undefined && (
          <span className={`inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold ${days < 0 ? 'bg-rose text-rose-ink' : days <= 7 ? 'bg-butter text-butter-ink' : 'bg-mint text-mint-ink'}`}>
            {dueLabel(days).label}
          </span>
        )}
      </div>

      {/* Rush */}
      <fieldset>
        <legend className="text-sm font-semibold mb-2">{t('commissions.terms.rushOrder')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {RUSH_LEVELS.map((r) => {
            const pct = rushPctFor(r, rules)
            return (
              <button
                key={r}
                type="button"
                aria-pressed={form.rush === r}
                onClick={() => update({ rush: r })}
                className={`rounded-2xl border-2 px-3 py-2.5 text-left min-h-14 transition-colors ${form.rush === r ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'}`}
              >
                <span className="block text-sm font-semibold">{RUSH_LABEL[r]}</span>
                <span className="block text-xs text-ink-soft">{pct ? `+${pct}%` : t('commissions.terms.noSurcharge')}</span>
              </button>
            )
          })}
        </div>
        {warning && (
          <p className="mt-2 flex items-start gap-2 text-sm text-butter-ink bg-butter/50 rounded-xl px-3 py-2">
            <AlertTriangle className="size-4 mt-0.5 shrink-0" /> {warning}
          </p>
        )}
      </fieldset>

      {/* Commercial */}
      <label className="flex items-center justify-between gap-4 rounded-2xl border border-line px-4 py-3 cursor-pointer">
        <span>
          <span className="block text-sm font-semibold uppercase tracking-wide">{t('commissions.terms.commercialMerch')}</span>
          <span className="block text-xs text-ink-soft">{t('commissions.terms.commercialSub', { pct: rules.commercialPct })}{form.commercial ? ` · ${formatEUR(price.commercial)}` : ''}</span>
        </span>
        <input type="checkbox" role="switch" className="size-6 accent-deep-purple" checked={form.commercial} onChange={(e) => update({ commercial: e.target.checked })} />
      </label>

      {/* Privacy */}
      <fieldset>
        <legend className="text-sm font-semibold mb-2">{t('commissions.terms.privacyLegend')}</legend>
        <div className="grid gap-1.5">
          {PRIVACY_OPTIONS.map((p) => (
            <label key={p} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer ${form.privacy.option === p ? 'border-deep-purple bg-lavender-light' : 'border-line'}`}>
              <input type="radio" name="privacy" className="size-4 accent-deep-purple" checked={form.privacy.option === p} onChange={() => update((f) => ({ privacy: { ...f.privacy, option: p } }))} />
              <span className="text-sm flex-1">{PRIVACY_LABEL[p]}</span>
              {p === 'nda' && <span className="text-xs font-semibold text-deep-purple">+{formatEUR(rules.ndaFee)}</span>}
            </label>
          ))}
        </div>
        {form.privacy.option === 'other' && (
          <Textarea className="mt-2" value={form.privacy.notes} onChange={(e) => update((f) => ({ privacy: { ...f.privacy, notes: e.target.value } }))} placeholder={t('commissions.terms.privacyPlaceholder')} />
        )}
      </fieldset>

      {/* Pricing summary */}
      <div className="rounded-2xl bg-canvas p-4">
        <h3 className="font-semibold mb-2">{t('commissions.terms.summary')}</h3>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
          <dt>{t('commissions.terms.basePrice')} <span className="text-ink-soft">({tp('commissions.assetCount', form.items.length)})</span></dt>
          <dd className="tabular-nums text-right">{formatEUR(price.base)}</dd>
          {price.commercial > 0 && (<><dt>{t('commissions.terms.commercialLine', { pct: price.commercialPct })}</dt><dd className="tabular-nums text-right">{formatEUR(price.commercial)}</dd></>)}
          {price.privacy > 0 && (<><dt>{t('commissions.privacyFeeNda')}</dt><dd className="tabular-nums text-right">{formatEUR(price.privacy)}</dd></>)}
          {price.rush > 0 && (<><dt>{t('commissions.terms.rushLine', { level: RUSH_LABEL[form.rush], pct: price.rushPct })}</dt><dd className="tabular-nums text-right">{formatEUR(price.rush)}</dd></>)}
          <dt className="font-semibold border-t border-line pt-1.5 mt-1">{t('commissions.terms.calculatedTotal')}</dt>
          <dd className="font-semibold tabular-nums text-right border-t border-line pt-1.5 mt-1">{formatEUR(price.computed)}</dd>
        </dl>
        <Field label={t('commissions.terms.override')} hint={t('commissions.terms.overrideHint')} className="mt-3">
          <div className="flex gap-2">
            <Input
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={form.priceOverride ?? ''}
              placeholder={String(price.computed)}
              onChange={(e) => update({ priceOverride: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)) })}
            />
            {price.overridden && (
              <button type="button" onClick={() => update({ priceOverride: undefined })} className="shrink-0 px-3 text-sm font-semibold text-deep-purple hover:underline">
                {t('commissions.terms.useCalculated')}
              </button>
            )}
          </div>
        </Field>
        <p className="mt-3 flex items-baseline justify-between font-display text-2xl font-semibold">
          <span>{t('commissions.total')}</span>
          <span className="tabular-nums">{formatEUR(price.total)}</span>
        </p>
      </div>
    </section>
  )
}


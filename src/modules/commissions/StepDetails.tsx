import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, CalendarClock, X } from 'lucide-react'
import { saveFile, deleteFiles } from '@/db/files'
import { tp, useT } from '@/i18n'
import { db } from '@/db/db'
import { getArtistProfile } from '@/db/settings'
import {
  LICENSE_LABEL,
  PRIVACY_LABEL,
  RUSH_LABEL,
  type DeliveryTime,
  type LicenseKey,
  type PrivacyOption,
  type RushLevel,
  type Service,
} from '@/db/types'
import { formatEUR, priceOrder, rushPctFor } from '@/lib/pricing'
import { licenseExtra, licensesOf, patchSelection } from '@/lib/serviceOptions'
import { serviceLabel } from '@/lib/serviceName'
import { dateIn, daysRemaining, dueLabel, formatDateLong, rushMismatch, tzOffsetLabel } from '@/lib/time'
import { Field, Input, Textarea } from '@/ui/Field'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { deadlineFromDelivery, longestDelivery } from './logic'
import { PaletteEditor } from './PaletteEditor'
import { PriceRows } from './PriceRows'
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
  )
}

const RUSH_LEVELS: RushLevel[] = ['standard', 'week', 'express']
const PRIVACY_OPTIONS: PrivacyOption[] = ['public', 'final_only', 'nda', 'other']

export function Terms({ form, update }: StepProps) {
  const { t } = useT()
  const profile = useLiveQuery(() => getArtistProfile(), [])
  const tz = form.deadline?.tz ?? profile?.timezone ?? 'UTC'
  const days = form.deadline ? daysRemaining(form.deadline) : undefined
  const warning = rushMismatch(form.rush, days)
  const price = priceOrder(form)
  const rules = form.pricingRules
  const serviceIds = (form.serviceSelections ?? []).flatMap((x) => (x.serviceId ? [x.serviceId] : []))
  const services = useLiveQuery(
    async () => (await db.services.bulkGet(serviceIds)).filter((s): s is Service => !!s),
    [serviceIds.join(',')],
  )
  const delivery = longestDelivery(services ?? [])
  const suggested = !form.deadline && delivery && profile ? deadlineFromDelivery(dateIn(tz), delivery) : undefined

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

      {suggested && delivery && (
        <button
          type="button"
          onClick={() => update({ deadline: { date: suggested, tz } })}
          className="-mt-3 justify-self-start inline-flex min-h-11 items-center gap-2 rounded-full bg-lavender-light px-4 py-1.5 text-left text-sm font-semibold text-deep-purple hover:bg-lavender"
        >
          <CalendarClock className="size-4 shrink-0" />
          {t('commissions.terms.fromDelivery', { time: deliveryLabel(delivery), date: formatDateLong(suggested) })}
        </button>
      )}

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

      {/* Licenses: wait for the services, so a tap never stores default percentages. */}
      {services && <Licenses form={form} update={update} services={services} />}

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
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
          <PriceRows price={price} rush={form.rush} count={form.items.length} />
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


function deliveryLabel(time: DeliveryTime) {
  return tp(time.endsWith('w') ? 'commissions.terms.weeks' : 'commissions.terms.months', Number(time.slice(0, -1)))
}

const LICENSE_DESC = {
  personal: 'commissions.license.personal',
  content: 'commissions.license.content',
  merch: 'commissions.license.merch',
} as const satisfies Record<LicenseKey, string>

/** One license per service in the cart. The stored percentage changes only when picked again. */
function Licenses({ form, update, services }: StepProps & { services: Service[] }) {
  const { t } = useT()
  const selections = (form.serviceSelections ?? []).filter((x) => form.items.some((i) => i.serviceId === x.serviceId))
  if (!selections.length) return null
  return (
    <div className="grid gap-4">
      <h3 className="text-sm font-semibold">{t('commissions.license.title')}</h3>
      {selections.map((sel) => {
        const name = serviceLabel(form.items.find((i) => i.serviceId === sel.serviceId)!.serviceName)
        const options = licensesOf(services.find((s) => s.id === sel.serviceId), form.pricingRules).filter(
          (l) => l.enabled || l.key === sel.license.key,
        )
        return (
          <fieldset key={sel.serviceId ?? '-'} className="min-w-0">
            <legend className="text-xs font-bold uppercase tracking-widest text-ink-soft mb-1.5">{name}</legend>
            <div role="radiogroup" aria-label={name} className="grid sm:grid-cols-3 gap-2">
              {options.map((l) => {
                const on = sel.license.key === l.key
                const extra = licenseExtra(on ? sel.license : l, formatEUR)
                return (
                  <button
                    key={l.key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() =>
                      update((f) => ({
                        serviceSelections: patchSelection(f.serviceSelections ?? [], sel.serviceId, { license: { key: l.key, pct: l.pct, ...(l.fee !== undefined ? { fee: l.fee } : {}) } }),
                      }))
                    }
                    className={`flex min-h-14 flex-col gap-1 rounded-2xl border-2 px-3 py-2.5 text-left transition-colors ${
                      on ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'
                    }`}
                  >
                    <span className="text-sm font-semibold">{LICENSE_LABEL[l.key]}</span>
                    <span className="text-xs text-ink-soft flex-1">{t(LICENSE_DESC[l.key])}</span>
                    <span className="text-xs font-semibold text-deep-purple">{extra ?? t('commissions.license.included')}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>
        )
      })}
    </div>
  )
}

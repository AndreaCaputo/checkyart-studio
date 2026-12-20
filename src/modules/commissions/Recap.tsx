import { useLiveQuery } from 'dexie-react-hooks'
import { serviceLabel } from '@/lib/serviceName'
import { AlertCircle, CheckCircle2, Cloud, Loader2, Minus, Pencil, Sparkles } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { PLATFORM_LABEL, PRIVACY_LABEL, RUSH_LABEL } from '@/db/types'
import { formatEUR, priceOrder } from '@/lib/pricing'
import { daysRemaining, dueLabel, formatDateLong } from '@/lib/time'
import { assetTypeLabel } from '@/modules/export/platformSpecs'
import { Button } from '@/ui/Button'
import { Swatch, Thumb } from '@/ui/misc'
import { effectivePlatforms, groupCart, removeLine, type PlatformOption, type StepKey, type ValidationIssue, STEPS } from './logic'
import type { StepProps } from './wizardTypes'

/** Always-visible order recap: compact, grouped by service, with the full price breakdown. */
export function Recap({
  form,
  update,
  saving,
  orderCode,
  options,
  issues,
  busy,
  onGo,
  onSave,
  onSaveAndTemplate,
}: StepProps & {
  saving: 'idle' | 'saving' | 'saved' | 'error'
  orderCode?: string
  options: PlatformOption[]
  issues: ValidationIssue[]
  busy: boolean
  onGo: (k: StepKey) => void
  onSave: () => void
  onSaveAndTemplate: () => void
}) {
  const { t } = useT()
  const client = useLiveQuery(() => (form.clientId ? db.clients.get(form.clientId) : undefined), [form.clientId])
  const groups = groupCart(form.items)
  const price = priceOrder(form)
  const platforms = effectivePlatforms(form.platforms, options)
  const days = form.deadline ? daysRemaining(form.deadline) : undefined
  const assetIds = [...new Set(form.items.flatMap((i) => (i.catalogItemId ? [i.catalogItemId] : [])))]
  const images = useLiveQuery(
    async () => new Map((await db.catalogItems.bulkGet(assetIds)).flatMap((a) => (a ? [[a.id, a.imageFileId] as const] : []))),
    [assetIds.join(',')],
  )

  return (
    <aside className="card overflow-hidden">
      <div className="bg-gradient-to-br from-deep-purple to-deep-purple-dark text-on-accent px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">{t('commissions.recap.title')}</p>
          <SaveState saving={saving} />
        </div>
        <p className="font-display text-2xl font-semibold mt-1">{orderCode ?? t('commissions.recap.newOrder')}</p>
      </div>

      <dl className="px-5 py-2 text-sm divide-y divide-line">
        <Section label={t('commissions.step.client')} onEdit={() => onGo('client')}>
          {client ? (
            <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="font-semibold">{client.name}</span>
              <span className="font-mono text-xs text-deep-purple">{client.code}</span>
            </span>
          ) : (
            <Missing />
          )}
        </Section>

        <Section block label={t('commissions.recap.assetsLabel', { n: form.items.length })} onEdit={() => onGo('assets')}>
          {groups.length === 0 ? (
            <Missing />
          ) : (
            <ul className="grid gap-3 max-h-80 overflow-y-auto pr-1">
              {groups.map((g) => (
                <li key={g.key}>
                  <p className="flex justify-between gap-2 font-semibold">
                    <span className="min-w-0 truncate">{serviceLabel(g.serviceName)}</span>
                    <span className="tabular-nums text-ink-soft font-normal">{formatEUR(g.subtotal)}</span>
                  </p>
                  <ul className="mt-1.5 grid gap-1.5">
                    {g.rows.map((r) => (
                      <li key={r.key} className="flex items-center gap-2.5">
                        <Thumb fileId={r.catalogItemId ? images?.get(r.catalogItemId) : undefined} className="size-11 shrink-0" fit="cover" />
                        <span className="flex-1 min-w-0 leading-tight">
                          <span className="block truncate text-ink font-medium">
                            {r.name || <em>{t('commissions.recap.unnamed')}</em>}
                            {r.qty > 1 && <span className="font-semibold"> × {r.qty}</span>}
                          </span>
                          <span className="font-mono text-xs text-deep-purple">{r.code}</span>
                        </span>
                        <button
                          type="button"
                          aria-label={t('commissions.recap.removeOneAria', { name: r.name })}
                          title={t('commissions.recap.removeOne')}
                          onClick={() => update((f) => ({ items: removeLine(f.items, r.ids[r.ids.length - 1]) }))}
                          className="grid place-items-center size-8 shrink-0 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink"
                        >
                          <Minus className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section label={t('commissions.step.platforms')} onEdit={() => onGo('platforms')}>
          {platforms.length === 0 ? (
            <Missing />
          ) : (
            <ul className="grid gap-1.5">
              {platforms.map((p) => (
                <li key={p}>
                  <span className="font-semibold uppercase text-xs tracking-wide">{PLATFORM_LABEL[p]}</span>
                  {options
                    .find((o) => o.platform === p)!
                    .formats.map((f) => (
                      <span key={f.assetType} className="block text-ink-soft">
                        {assetTypeLabel(p, f.assetType)}: {f.sizes}
                      </span>
                    ))}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section label={t('commissions.deadline')} onEdit={() => onGo('terms')}>
          {form.deadline && days !== undefined ? (
            <span>
              {formatDateLong(form.deadline.date)} · <span className={days < 0 ? 'text-rose-ink font-semibold' : 'text-ink-soft'}>{dueLabel(days).label}</span>
            </span>
          ) : (
            <span className="text-ink-soft">—</span>
          )}
        </Section>
          <Section label={t('commissions.rush')}>
            {RUSH_LABEL[form.rush]}
            {price.rush > 0 && <span className="block text-ink-soft">+{price.rushPct}% · {formatEUR(price.rush)}</span>}
          </Section>
          <Section label={t('commissions.commercial')}>
            {form.commercial ? (
              <>
                {t('common.yes')}<span className="block text-ink-soft">+{price.commercialPct}% · {formatEUR(price.commercial)}</span>
              </>
            ) : (
              t('common.no')
            )}
          </Section>
        <Section label={t('commissions.privacy')}>
          {PRIVACY_LABEL[form.privacy.option]}
          {price.privacy > 0 && <span className="text-ink-soft"> · {formatEUR(price.privacy)}</span>}
        </Section>
        {form.palette.length > 0 && (
          <Section label={t('commissions.paletteLabel')}>
            <span className="flex flex-wrap gap-1">{form.palette.map((c) => <Swatch key={c.id} hex={c.hex} size="size-5" />)}</span>
          </Section>
        )}

        <div className="py-3">
          <dt className="text-[11px] font-bold uppercase tracking-widest text-ink-soft mb-1">{t('commissions.total')}</dt>
          <dd className="grid grid-cols-[1fr_auto] gap-y-0.5 text-ink-soft">
            <span>{t('commissions.recap.base')}</span>
            <span className="tabular-nums text-right">{formatEUR(price.base)}</span>
            {price.commercial > 0 && (<><span>{t('commissions.recap.commercial')}</span><span className="tabular-nums text-right">{formatEUR(price.commercial)}</span></>)}
            {price.privacy > 0 && (<><span>{t('commissions.recap.privacyFee')}</span><span className="tabular-nums text-right">{formatEUR(price.privacy)}</span></>)}
            {price.rush > 0 && (<><span>{t('commissions.recap.rush')}</span><span className="tabular-nums text-right">{formatEUR(price.rush)}</span></>)}
            {price.overridden && (<><span>{t('commissions.priceComputed')}</span><span className="tabular-nums text-right line-through">{formatEUR(price.computed)}</span></>)}
            <span className="font-display text-2xl font-semibold text-ink mt-1">{price.overridden ? t('commissions.priceAgreed') : t('commissions.total')}</span>
            <span className="font-display text-2xl font-semibold text-ink tabular-nums text-right mt-1">{formatEUR(price.total)}</span>
          </dd>
        </div>
      </dl>

      <div className="px-5 pb-5 grid gap-2">
        {issues.length > 0 && (
          <ul className="text-xs text-butter-ink bg-butter/60 rounded-xl p-3 grid gap-1">
            {issues.map((i) => (
              <li key={i.message}>
                <button type="button" onClick={() => onGo(i.step)} className="flex gap-1.5 text-left hover:underline">
                  <AlertCircle className="size-3.5 shrink-0 mt-0.5" /> {STEPS.find((s) => s.key === i.step)?.label}: {i.message}
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button size="lg" icon={<Sparkles className="size-4" />} disabled={issues.length > 0 || busy} onClick={onSaveAndTemplate}>
          {t('commissions.saveAndTemplate')}
        </Button>
        <Button variant="secondary" disabled={issues.length > 0 || busy} onClick={onSave}>
          {t('commissions.saveCommission')}
        </Button>
      </div>
    </aside>
  )
}

/** One recap row: label on the left, value on the right (block = value below, full width). */
function Section({ label, onEdit, block, children }: { label: string; onEdit?: () => void; block?: boolean; children: React.ReactNode }) {
  const { t } = useT()
  const edit = onEdit && (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`${t('common.edit')}: ${label}`}
      title={t('common.edit')}
      className="grid place-items-center size-8 shrink-0 -my-1 rounded-full text-deep-purple hover:bg-lavender-light"
    >
      <Pencil className="size-3.5" />
    </button>
  )
  if (block)
    return (
      <div className="py-3">
        <dt className="flex items-center justify-between gap-2 mb-2 text-[11px] font-bold uppercase tracking-widest text-ink-soft">
          {label}
          {edit}
        </dt>
        <dd>{children}</dd>
      </div>
    )
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-start gap-x-3 py-2.5">
      <dt className="pt-0.5 text-[11px] font-bold uppercase tracking-widest text-ink-soft leading-tight">{label}</dt>
      <dd className="min-w-0">{children}</dd>
      {edit ?? <span className="w-8" />}
    </div>
  )
}

function Missing() {
  const { t } = useT()
  return <span className="text-ink-soft italic">{t('commissions.toComplete')}</span>
}

function SaveState({ saving }: { saving: 'idle' | 'saving' | 'saved' | 'error' }) {
  const { t } = useT()
  if (saving === 'saving')
    return (
      <span className="flex items-center gap-1 text-xs opacity-90">
        <Loader2 className="size-3.5 animate-spin" /> {t('commissions.recap.saving')}
      </span>
    )
  if (saving === 'saved')
    return (
      <span className="flex items-center gap-1 text-xs opacity-90">
        <CheckCircle2 className="size-3.5" /> {t('commissions.recap.saved')}
      </span>
    )
  if (saving === 'error')
    return (
      <span className="flex items-center gap-1 text-xs bg-rose text-rose-ink rounded-full px-2">
        <AlertCircle className="size-3.5" /> {t('commissions.recap.error')}
      </span>
    )
  return (
    <span className="flex items-center gap-1 text-xs opacity-80">
      <Cloud className="size-3.5" /> {t('commissions.recap.auto')}
    </span>
  )
}

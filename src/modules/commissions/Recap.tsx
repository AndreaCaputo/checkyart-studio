import { useLiveQuery } from 'dexie-react-hooks'
import { AlertCircle, CheckCircle2, Cloud, Loader2, Minus, Sparkles } from 'lucide-react'
import { db } from '@/db/db'
import { PLATFORM_LABEL, PRIVACY_LABEL, RUSH_LABEL } from '@/db/types'
import { formatEUR, priceOrder } from '@/lib/pricing'
import { daysRemaining, dueLabel, formatDateLong } from '@/lib/time'
import { assetTypeLabel } from '@/modules/export/platformSpecs'
import { Button } from '@/ui/Button'
import { Swatch } from '@/ui/misc'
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
  const client = useLiveQuery(() => (form.clientId ? db.clients.get(form.clientId) : undefined), [form.clientId])
  const groups = groupCart(form.items)
  const price = priceOrder(form)
  const platforms = effectivePlatforms(form.platforms, options)
  const days = form.deadline ? daysRemaining(form.deadline) : undefined

  return (
    <aside className="card overflow-hidden">
      <div className="bg-gradient-to-br from-deep-purple to-deep-purple-dark text-on-accent px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">Order Recap</p>
          <SaveState saving={saving} />
        </div>
        <p className="font-display text-2xl font-semibold mt-1">{orderCode ?? 'Nuova commissione'}</p>
      </div>

      <dl className="px-5 py-4 grid gap-3.5 text-sm">
        <Section label="Client" onEdit={() => onGo('client')}>
          {client ? (
            <span>
              <span className="font-semibold">{client.name}</span> <span className="font-mono text-xs text-deep-purple">{client.code}</span>
            </span>
          ) : (
            <Missing />
          )}
        </Section>

        <Section label={`Services & Assets · ${form.items.length}`} onEdit={() => onGo('assets')}>
          {groups.length === 0 ? (
            <Missing />
          ) : (
            <ul className="grid gap-2.5 max-h-72 overflow-y-auto pr-1">
              {groups.map((g) => (
                <li key={g.key}>
                  <p className="flex justify-between gap-2 font-semibold">
                    <span>{g.serviceName}</span>
                    <span className="tabular-nums text-ink-soft font-normal">{formatEUR(g.subtotal)}</span>
                  </p>
                  <ul className="mt-0.5 grid gap-0.5">
                    {g.rows.map((r) => (
                      <li key={r.key} className="group flex items-center gap-2 text-ink-soft">
                        <span className="flex-1 min-w-0">
                          <span className="text-ink">{r.name || <em>senza nome</em>}</span> · <span className="font-mono text-xs text-deep-purple">{r.code}</span>
                          {r.qty > 1 && <span className="font-semibold text-ink"> × {r.qty}</span>}
                        </span>
                        <button
                          type="button"
                          aria-label={`Togli un ${r.name}`}
                          title="Togli uno"
                          onClick={() => update((f) => ({ items: removeLine(f.items, r.ids[r.ids.length - 1]) }))}
                          className="grid place-items-center size-7 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink"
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

        <Section label="Platforms" onEdit={() => onGo('platforms')}>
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

        <Section label="Deadline" onEdit={() => onGo('details')}>
          {form.deadline && days !== undefined ? (
            <span>
              {formatDateLong(form.deadline.date)} · <span className={days < 0 ? 'text-rose-ink font-semibold' : 'text-ink-soft'}>{dueLabel(days).label}</span>
            </span>
          ) : (
            <span className="text-ink-soft">—</span>
          )}
        </Section>
        <div className="grid grid-cols-2 gap-3">
          <Section label="Rush">
            {RUSH_LABEL[form.rush]}
            {price.rush > 0 && <span className="block text-ink-soft">+{price.rushPct}% · {formatEUR(price.rush)}</span>}
          </Section>
          <Section label="Commercial">
            {form.commercial ? (
              <>
                Sì<span className="block text-ink-soft">+{price.commercialPct}% · {formatEUR(price.commercial)}</span>
              </>
            ) : (
              'No'
            )}
          </Section>
        </div>
        <Section label="Privacy">
          {PRIVACY_LABEL[form.privacy.option]}
          {price.privacy > 0 && <span className="text-ink-soft"> · {formatEUR(price.privacy)}</span>}
        </Section>
        {form.palette.length > 0 && (
          <Section label="Palette">
            <span className="flex flex-wrap gap-1">{form.palette.map((c) => <Swatch key={c.id} hex={c.hex} size="size-5" />)}</span>
          </Section>
        )}

        <div className="border-t border-line pt-3">
          <dt className="text-[11px] font-bold uppercase tracking-widest text-ink-soft mb-1">Total</dt>
          <dd className="grid grid-cols-[1fr_auto] gap-y-0.5 text-ink-soft">
            <span>Base</span>
            <span className="tabular-nums text-right">{formatEUR(price.base)}</span>
            {price.commercial > 0 && (<><span>+ Commercial</span><span className="tabular-nums text-right">{formatEUR(price.commercial)}</span></>)}
            {price.privacy > 0 && (<><span>+ Privacy fee</span><span className="tabular-nums text-right">{formatEUR(price.privacy)}</span></>)}
            {price.rush > 0 && (<><span>+ Rush</span><span className="tabular-nums text-right">{formatEUR(price.rush)}</span></>)}
            {price.overridden && (<><span>Calcolato</span><span className="tabular-nums text-right line-through">{formatEUR(price.computed)}</span></>)}
            <span className="font-display text-2xl font-semibold text-ink mt-1">{price.overridden ? 'Prezzo concordato' : 'Total'}</span>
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
          SAVE &amp; CREATE TEMPLATE
        </Button>
        <Button variant="secondary" disabled={issues.length > 0 || busy} onClick={onSave}>
          Salva commissione
        </Button>
      </div>
    </aside>
  )
}

function Section({ label, onEdit, children }: { label: string; onEdit?: () => void; children: React.ReactNode }) {
  return (
    <div>
      <dt className="flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-ink-soft mb-0.5">
        {label}
        {onEdit && (
          <button type="button" onClick={onEdit} className="normal-case tracking-normal font-semibold text-deep-purple hover:underline">
            Modifica
          </button>
        )}
      </dt>
      <dd>{children}</dd>
    </div>
  )
}

const Missing = () => <span className="text-ink-soft italic">da completare</span>

function SaveState({ saving }: { saving: 'idle' | 'saving' | 'saved' | 'error' }) {
  if (saving === 'saving')
    return (
      <span className="flex items-center gap-1 text-xs opacity-90">
        <Loader2 className="size-3.5 animate-spin" /> Salvataggio…
      </span>
    )
  if (saving === 'saved')
    return (
      <span className="flex items-center gap-1 text-xs opacity-90">
        <CheckCircle2 className="size-3.5" /> Bozza salvata
      </span>
    )
  if (saving === 'error')
    return (
      <span className="flex items-center gap-1 text-xs bg-rose text-rose-ink rounded-full px-2">
        <AlertCircle className="size-3.5" /> Errore salvataggio
      </span>
    )
  return (
    <span className="flex items-center gap-1 text-xs opacity-80">
      <Cloud className="size-3.5" /> Salvataggio automatico
    </span>
  )
}

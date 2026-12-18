import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { AlertCircle, CheckCircle2, Cloud, Loader2, Sparkles } from 'lucide-react'
import { db } from '@/db/db'
import { CATEGORY_LABEL, PLATFORM_LABEL } from '@/db/types'
import { Button } from '@/ui/Button'
import { Input } from '@/ui/Field'
import { Swatch, Tag, Thumb } from '@/ui/misc'
import { computeTotal, validateOrder } from './logic'
import type { OrderForm } from './useOrderDraft'

export function Recap({
  form,
  saving,
  orderCode,
  onTotalChange,
  onSave,
  onSaveAndTemplate,
  busy,
}: {
  form: OrderForm
  saving: 'idle' | 'saving' | 'saved' | 'error'
  orderCode?: string
  onTotalChange: (v: number | undefined) => void
  onSave: () => void
  onSaveAndTemplate: () => void
  busy: boolean
}) {
  const client = useLiveQuery(() => (form.clientId ? db.clients.get(form.clientId) : undefined), [form.clientId])
  const service = useLiveQuery(() => (form.serviceId ? db.services.get(form.serviceId) : undefined), [form.serviceId])
  const catalogIds = form.items.map((i) => i.catalogItemId).filter((x): x is string => !!x)
  const catalog = useLiveQuery(() => db.catalogItems.bulkGet(catalogIds), [catalogIds.join(',')])
  const byId = useMemo(() => new Map((catalog ?? []).filter((c) => !!c).map((c) => [c!.id, c!])), [catalog])
  const suggested = computeTotal(form.items, service, byId)
  const issues = validateOrder(form)

  return (
    <aside className="card overflow-hidden">
      <div className="bg-gradient-to-br from-deep-purple to-soft-purple text-white px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">Order Recap</p>
          <SaveState saving={saving} />
        </div>
        <p className="font-display text-2xl font-semibold mt-1">{orderCode ?? 'Nuova commissione'}</p>
      </div>

      <dl className="px-5 py-4 grid gap-3 text-sm">
        <Row label="Cliente">{client ? `#${client.code} · ${client.displayName}` : <Missing />}</Row>
        <Row label="Categoria">{CATEGORY_LABEL[form.category]}</Row>
        <Row label="Servizio">{service?.name ?? <span className="text-ink-soft">—</span>}</Row>
        <div>
          <dt className="text-xs font-semibold text-ink-soft mb-1.5">
            Asset selezionati <span className="text-deep-purple">({form.items.length})</span>
          </dt>
          <dd>
            {form.items.length === 0 ? (
              <Missing />
            ) : (
              <ul className="grid gap-1.5 max-h-64 overflow-y-auto pr-1">
                {form.items.map((it) => (
                  <li key={it.id} className="flex items-center gap-2">
                    {it.catalogItemId ? (
                      <Thumb fileId={byId.get(it.catalogItemId)?.imageFileId} className="size-8" />
                    ) : (
                      <span className="grid place-items-center size-8 rounded-lg bg-lavender-light text-[10px] font-bold text-deep-purple">{it.code}</span>
                    )}
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-mono text-[11px] text-deep-purple mr-1.5">{it.code}</span>
                      {it.name || <em className="text-ink-soft">senza nome</em>}
                      {it.tier && <span className="text-ink-soft"> · {it.tier}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <Row label="Quantità">{form.items.length}</Row>
        <Row label="Piattaforme">
          {form.platforms.length ? (
            <span className="flex flex-wrap gap-1 justify-end">{form.platforms.map((p) => <Tag key={p}>{PLATFORM_LABEL[p]}</Tag>)}</span>
          ) : (
            <Missing />
          )}
        </Row>
        <Row label="Palette">
          {form.palette.length ? (
            <span className="flex flex-wrap gap-1 justify-end">{form.palette.map((c) => <Swatch key={c.id} hex={c.hex} size="size-5" />)}</span>
          ) : (
            <span className="text-ink-soft">—</span>
          )}
        </Row>
        <Row label="Reference">{form.referenceFileIds.length || '—'}</Row>
        {form.notes && (
          <div>
            <dt className="text-xs font-semibold text-ink-soft mb-1">Note</dt>
            <dd className="text-ink-soft line-clamp-3">{form.notes}</dd>
          </div>
        )}
        <div className="border-t border-line pt-3">
          <dt className="text-xs font-semibold text-ink-soft mb-1.5">Totale indicativo (€)</dt>
          <dd className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              step="0.01"
              aria-label="Totale indicativo"
              placeholder={suggested !== undefined ? String(suggested) : 'non configurato'}
              value={form.totalPrice ?? ''}
              onChange={(e) => onTotalChange(e.target.value === '' ? undefined : Number(e.target.value))}
              className="font-display text-lg font-semibold"
            />
            {suggested !== undefined && form.totalPrice !== suggested && (
              <Button size="sm" variant="ghost" onClick={() => onTotalChange(suggested)}>
                Usa €{suggested}
              </Button>
            )}
          </dd>
        </div>
      </dl>

      <div className="px-5 pb-5 grid gap-2">
        {issues.length > 0 && (
          <ul className="text-xs text-butter-ink bg-butter/60 rounded-xl p-3 grid gap-1">
            {issues.map((i) => (
              <li key={i.message} className="flex gap-1.5">
                <AlertCircle className="size-3.5 shrink-0 mt-0.5" /> Step {i.step}: {i.message}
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

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-xs font-semibold text-ink-soft pt-0.5">{label}</dt>
      <dd className="text-right font-medium min-w-0">{children}</dd>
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

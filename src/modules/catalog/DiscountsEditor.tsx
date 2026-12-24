import { Plus } from 'lucide-react'
import { useT } from '@/i18n'
import { uuid } from '@/db/records'
import type { QuantityDiscount } from '@/db/types'
import { formatEUR, reachedDiscount } from '@/lib/pricing'
import { Button } from '@/ui/Button'
import { Input, Select } from '@/ui/Field'
import { Tag } from '@/ui/misc'
import { DoneButton, useOpenCard } from '@/ui/useOpenCard'
import { AmountInput, RowActions, SummaryButton } from './optionParts'

export const discountIncomplete = (d: QuantityDiscount) => d.minQty < 2 || !(Number.isFinite(d.value) && d.value >= 0) || (d.type === 'pct' && d.value > 100)

/** "From N assets, −X% / −X €", with the resulting price per quantity as a check. */
export function DiscountsEditor({ list, onChange, price }: { list: QuantityDiscount[]; onChange: (d: QuantityDiscount[]) => void; price: number | undefined }) {
  const { t } = useT()
  const patch = (id: string, p: Partial<QuantityDiscount>) => onChange(list.map((d) => (d.id === id ? { ...d, ...p } : d)))
  const { open, toggle, cardRef } = useOpenCard()
  const add = () => {
    const d: QuantityDiscount = { id: uuid(), minQty: (list.at(-1)?.minQty ?? 3) + 1, type: 'pct', value: 10 }
    onChange([...list, d])
    toggle(d.id)
  }
  const top = Math.min(12, Math.max(4, ...list.map((d) => d.minQty || 0)))
  const totalFor = (n: number) => {
    const full = (price ?? 0) * n
    const d = reachedDiscount(list, n)
    return Math.max(0, d ? full - (d.type === 'pct' ? (full * d.value) / 100 : d.value) : full)
  }
  return (
    <div className="grid gap-3">
      <div>
        <h4 className="text-sm font-semibold">{t('catalog.svc.discounts')}</h4>
        <p className="text-xs text-ink-soft">{t('catalog.svc.discountsHint')}</p>
      </div>
      {list.map((d) => open !== d.id ? (
        <div key={d.id} className="flex items-center rounded-2xl border border-line pr-1">
          <SummaryButton onClick={() => toggle(d.id)} label={t('catalog.svc.editAria', { name: t('catalog.svc.discounts') })}>
            <span className="text-sm">
              {t('catalog.svc.fromQty')} <strong>{d.minQty}</strong> {t('catalog.svc.assetsTake')}{' '}
              <strong>−{Number.isFinite(d.value) ? (d.type === 'pct' ? `${d.value}%` : formatEUR(d.value)) : '—'}</strong>
            </span>
            {discountIncomplete(d) && <Tag tone="rose">{t('catalog.svc.incomplete')}</Tag>}
          </SummaryButton>
          <RowActions name={t('catalog.svc.discounts')} onDuplicate={() => onChange([...list, { ...d, id: uuid(), minQty: d.minQty + 1 }])} onDelete={() => onChange(list.filter((x) => x.id !== d.id))} />
        </div>
      ) : (
        <div key={d.id} ref={cardRef(d.id)} className="flex flex-wrap items-center gap-2 text-sm">
          <span>{t('catalog.svc.fromQty')}</span>
          <Input
            type="number"
            min={2}
            className="!w-20 text-right"
            aria-label={t('catalog.svc.minQty')}
            value={d.minQty || ''}
            onChange={(e) => patch(d.id, { minQty: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
          />
          <span>{t('catalog.svc.assetsTake')}</span>
          <AmountInput value={d.value} onChange={(value) => patch(d.id, { value })} suffix="−" label={t('catalog.svc.discountValue')} className="w-24" />
          <Select className="!w-20" aria-label={t('catalog.svc.discountType')} value={d.type} onChange={(e) => patch(d.id, { type: e.target.value as 'pct' | 'amount' })}>
            <option value="pct">%</option>
            <option value="amount">€</option>
          </Select>
          <RowActions name={t('catalog.svc.discounts')} onDuplicate={() => onChange([...list, { ...d, id: uuid(), minQty: d.minQty + 1 }])} onDelete={() => onChange(list.filter((x) => x.id !== d.id))} />
          <DoneButton onClick={() => toggle(null)} />
        </div>
      ))}
      <Button variant="ghost" className="justify-self-start" icon={<Plus className="size-4" />} onClick={add}>
        {t('catalog.svc.addDiscount')}
      </Button>
      {!!price && (
        <ul className="flex flex-wrap gap-1.5 text-xs" aria-label={t('catalog.svc.priceTable')}>
          {Array.from({ length: top }, (_, i) => i + 1).map((n) => (
            <li key={n} className={`rounded-full px-2.5 py-1 tabular-nums ${reachedDiscount(list, n) ? 'bg-mint font-semibold text-mint-ink' : 'bg-canvas text-ink-soft'}`}>
              {n} = {Number.isFinite(totalFor(n)) ? formatEUR(totalFor(n)) : '—'}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

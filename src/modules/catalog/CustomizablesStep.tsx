import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { useT } from '@/i18n'
import { uuid } from '@/db/records'
import type { Customizable } from '@/db/types'
import { Button } from '@/ui/Button'
import { Input, Select } from '@/ui/Field'
import { Tag } from '@/ui/misc'
import { DoneButton, useOpenCard } from '@/ui/useOpenCard'
import { AssetLinks, AssetLinksPreview, AssetRail, EmptyHint, RowActions, StepIntro, SummaryButton, type OptionAsset, type RailValue } from './optionParts'

/** Free changes to the original design, managed from the design icons like the add-ons. */
export function CustomizablesStep({ list, onChange, assets, attempt }: { list: Customizable[]; onChange: (c: Customizable[]) => void; assets: OptionAsset[]; attempt: number }) {
  const { t, tp } = useT()
  const [sel, setSel] = useState<RailValue>(null)
  const matches = (c: Customizable, v: RailValue) => v === null || (v === 'service' ? !c.assetIds.length : c.assetIds.includes(v))
  const patch = (id: string, p: Partial<Customizable>) => onChange(list.map((c) => (c.id === id ? { ...c, ...p } : c)))
  const { open, toggle, setOpen, cardRef } = useOpenCard()
  useEffect(() => {
    const bad = attempt ? list.find((c) => !c.name.trim()) : undefined
    if (bad) {
      setSel(null)
      setOpen(bad.id)
    }
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = list.filter((c) => matches(c, sel) || c.id === open)
  const add = () => {
    const c: Customizable = { id: uuid(), name: '', note: '', assetIds: sel && sel !== 'service' ? [sel] : [] }
    onChange([...list, c])
    toggle(c.id)
  }
  const actions = (c: Customizable) => (
    <RowActions name={c.name} onDuplicate={() => onChange(list.flatMap((x) => (x.id === c.id ? [x, { ...x, id: uuid() }] : [x])))} onDelete={() => onChange(list.filter((x) => x.id !== c.id))} />
  )
  return (
    <div className="grid gap-4">
      <StepIntro title="Customizables">{t('catalog.svc.customIntro')}</StepIntro>
      <AssetRail assets={assets} value={sel} onChange={setSel} serviceLabel={t('catalog.svc.allDesigns')} countOf={(v) => list.filter((c) => matches(c, v)).length} />
      {!shown.length && <EmptyHint>{t('catalog.svc.customEmpty')}</EmptyHint>}
      <ul className="grid gap-2">
        {shown.map((c) => open !== c.id ? (
          <li key={c.id} className="flex items-center gap-1 rounded-2xl border border-line pr-1">
            <SummaryButton onClick={() => toggle(c.id)} label={t('catalog.svc.editAria', { name: c.name || t('catalog.svc.unnamed') })}>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{c.name.trim() || t('catalog.svc.unnamed')}</span>
                {c.note && <span className="block text-xs text-ink-soft">{c.note}</span>}
              </span>
              {!c.name.trim() ? <Tag tone="rose">{t('catalog.svc.incomplete')}</Tag> : !!c.maxColors && <Tag>{tp('catalog.svc.maxColorsN', c.maxColors)}</Tag>}
              <AssetLinksPreview ids={c.assetIds} assets={assets} />
            </SummaryButton>
            {actions(c)}
          </li>
        ) : (
          <li key={c.id} ref={cardRef(c.id)} className="grid gap-2 rounded-2xl border border-soft-purple p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input autoFocus value={c.name} onChange={(e) => patch(c.id, { name: e.target.value })} placeholder={t('catalog.svc.customName')} aria-label={t('catalog.svc.customName')} className="!w-auto min-w-40 flex-1 font-semibold" />
              <Select
                className="!w-auto"
                aria-label={t('catalog.svc.maxColors')}
                value={c.maxColors ?? 0}
                onChange={(e) => patch(c.id, { maxColors: Number(e.target.value) || undefined })}
              >
                <option value={0}>{t('catalog.svc.noColors')}</option>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {tp('catalog.svc.maxColorsN', n)}
                  </option>
                ))}
              </Select>
              {actions(c)}
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <Input value={c.note} onChange={(e) => patch(c.id, { note: e.target.value })} placeholder={t('catalog.svc.customNote')} aria-label={t('catalog.svc.customNote')} className="!w-auto min-w-40 flex-1" />
              <AssetLinks assets={assets} value={c.assetIds} onChange={(assetIds) => patch(c.id, { assetIds })} wholeLabel={t('catalog.svc.allDesigns')} />
              <DoneButton onClick={() => toggle(null)} />
            </div>
          </li>
        ))}
      </ul>
      <Button
        className="justify-self-start"
        icon={<Plus className="size-4" />}
        onClick={add}
      >
        {t('catalog.svc.addCustom')}
      </Button>
    </div>
  )
}

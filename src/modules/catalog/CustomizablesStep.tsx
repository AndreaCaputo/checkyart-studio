import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useT } from '@/i18n'
import { uuid } from '@/db/records'
import type { Customizable } from '@/db/types'
import { Button } from '@/ui/Button'
import { Input, Select } from '@/ui/Field'
import { AssetLinks, AssetRail, EmptyHint, RowActions, StepIntro, type OptionAsset, type RailValue } from './optionParts'

/** Free changes to the original design, managed from the design icons like the add-ons. */
export function CustomizablesStep({ list, onChange, assets }: { list: Customizable[]; onChange: (c: Customizable[]) => void; assets: OptionAsset[] }) {
  const { t, tp } = useT()
  const [sel, setSel] = useState<RailValue>(null)
  const matches = (c: Customizable, v: RailValue) => v === null || (v === 'service' ? !c.assetIds.length : c.assetIds.includes(v))
  const patch = (id: string, p: Partial<Customizable>) => onChange(list.map((c) => (c.id === id ? { ...c, ...p } : c)))
  const shown = list.filter((c) => matches(c, sel))
  return (
    <div className="grid gap-4">
      <StepIntro title="Customizables">{t('catalog.svc.customIntro')}</StepIntro>
      <AssetRail assets={assets} value={sel} onChange={setSel} serviceLabel={t('catalog.svc.allDesigns')} countOf={(v) => list.filter((c) => matches(c, v)).length} />
      {!shown.length && <EmptyHint>{t('catalog.svc.customEmpty')}</EmptyHint>}
      <ul className="grid gap-2">
        {shown.map((c) => (
          <li key={c.id} className="grid gap-2 rounded-2xl border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input value={c.name} onChange={(e) => patch(c.id, { name: e.target.value })} placeholder={t('catalog.svc.customName')} aria-label={t('catalog.svc.customName')} className="!w-auto min-w-40 flex-1 font-semibold" />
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
              <RowActions name={c.name} onDuplicate={() => onChange(list.flatMap((x) => (x.id === c.id ? [x, { ...x, id: uuid() }] : [x])))} onDelete={() => onChange(list.filter((x) => x.id !== c.id))} />
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <Input value={c.note} onChange={(e) => patch(c.id, { note: e.target.value })} placeholder={t('catalog.svc.customNote')} aria-label={t('catalog.svc.customNote')} className="!w-auto min-w-40 flex-1" />
              <AssetLinks assets={assets} value={c.assetIds} onChange={(assetIds) => patch(c.id, { assetIds })} wholeLabel={t('catalog.svc.allDesigns')} />
            </div>
          </li>
        ))}
      </ul>
      <Button
        className="justify-self-start"
        icon={<Plus className="size-4" />}
        onClick={() => onChange([...list, { id: uuid(), name: '', note: '', maxColors: 3, assetIds: sel && sel !== 'service' ? [sel] : [] }])}
      >
        {t('catalog.svc.addCustom')}
      </Button>
    </div>
  )
}

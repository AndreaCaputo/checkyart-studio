import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useT } from '@/i18n'
import { uuid } from '@/db/records'
import type { AddonGroup, AddonOption } from '@/db/types'
import { Button } from '@/ui/Button'
import { Input } from '@/ui/Field'
import { AmountInput, AssetLinks, AssetRail, EmptyHint, RowActions, StepIntro, type OptionAsset, type RailValue } from './optionParts'

const matches = (assetIds: string[], v: RailValue) => v === null || (v === 'service' ? !assetIds.length : assetIds.includes(v))

/** Paid extras. Pick a design icon, then add, copy, edit or delete what the client can buy for it. */
export function AddonsStep({ groups, onChange, assets }: { groups: AddonGroup[]; onChange: (g: AddonGroup[]) => void; assets: OptionAsset[] }) {
  const { t } = useT()
  const [sel, setSel] = useState<RailValue>(null)
  const linkTo = sel && sel !== 'service' ? [sel] : []
  const newOption = (): AddonOption => ({ id: uuid(), name: '', subtitle: '', price: 0, assetIds: linkTo })
  const patchGroup = (id: string, patch: Partial<AddonGroup>) => onChange(groups.map((g) => (g.id === id ? { ...g, ...patch } : g)))
  const patchOption = (g: AddonGroup, id: string, patch: Partial<AddonOption>) =>
    patchGroup(g.id, { options: g.options.map((o) => (o.id === id ? { ...o, ...patch } : o)) })
  const addGroup = () =>
    onChange([
      ...groups,
      {
        id: uuid(),
        title: groups.length ? '' : 'Add-ons',
        subtitle: groups.length ? '' : t('catalog.svc.addonsDefaultSubtitle'),
        choice: 'multiple',
        options: [newOption()],
      },
    ])
  const all = groups.flatMap((g) => g.options)

  return (
    <div className="grid gap-4">
      <StepIntro title="Add-ons">{t('catalog.svc.addonsIntro')}</StepIntro>
      <AssetRail
        assets={assets}
        value={sel}
        onChange={setSel}
        serviceLabel={t('catalog.svc.wholeService')}
        countOf={(v) => all.filter((o) => matches(o.assetIds, v)).length}
      />
      {!groups.length && <EmptyHint>{t('catalog.svc.addonsEmpty')}</EmptyHint>}
      {groups.map((g) => {
        const shown = g.options.filter((o) => matches(o.assetIds, sel))
        return (
          <section key={g.id} className="grid gap-3 rounded-2xl border border-line p-3 sm:p-4">
            <div className="flex flex-wrap items-start gap-2">
              <div className="grid min-w-48 flex-1 gap-2">
                <Input value={g.title} onChange={(e) => patchGroup(g.id, { title: e.target.value })} placeholder={t('catalog.svc.groupTitle')} aria-label={t('catalog.svc.groupTitle')} className="font-semibold" />
                <Input value={g.subtitle} onChange={(e) => patchGroup(g.id, { subtitle: e.target.value })} placeholder={t('catalog.svc.groupSubtitle')} aria-label={t('catalog.svc.groupSubtitle')} />
              </div>
              <div role="radiogroup" aria-label={t('catalog.svc.choice')} className="inline-flex rounded-full bg-canvas p-1">
                {(['single', 'multiple'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={g.choice === c}
                    title={t(c === 'single' ? 'catalog.svc.singleHint' : 'catalog.svc.multipleHint')}
                    onClick={() => patchGroup(g.id, { choice: c })}
                    className={`min-h-9 rounded-full px-3 text-xs font-semibold ${g.choice === c ? 'bg-surface text-deep-purple shadow-sm' : 'text-ink-soft'}`}
                  >
                    {t(c === 'single' ? 'catalog.svc.single' : 'catalog.svc.multiple')}
                  </button>
                ))}
              </div>
              <RowActions
                name={g.title}
                onDuplicate={() => onChange([...groups, { ...g, id: uuid(), options: g.options.map((o) => ({ ...o, id: uuid() })) }])}
                onDelete={() => onChange(groups.filter((x) => x.id !== g.id))}
              />
            </div>
            {shown.length > 0 && (
              <ul className="grid gap-2">
                {shown.map((o) => (
                  <li key={o.id} className="grid gap-2 rounded-2xl bg-lavender-light/40 p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Input value={o.name} onChange={(e) => patchOption(g, o.id, { name: e.target.value })} placeholder={t('catalog.svc.addonName')} aria-label={t('catalog.svc.addonName')} className="!w-auto min-w-40 flex-1 font-semibold" />
                      <AmountInput value={o.price} onChange={(price) => patchOption(g, o.id, { price })} suffix="€" label={t('catalog.svc.price')} className="w-28" />
                      <RowActions
                        name={o.name}
                        onDuplicate={() => {
                          const i = g.options.indexOf(o)
                          patchGroup(g.id, { options: [...g.options.slice(0, i + 1), { ...o, id: uuid() }, ...g.options.slice(i + 1)] })
                        }}
                        onDelete={() => patchGroup(g.id, { options: g.options.filter((x) => x.id !== o.id) })}
                      />
                    </div>
                    <div className="flex flex-wrap items-start gap-2">
                      <Input value={o.subtitle} onChange={(e) => patchOption(g, o.id, { subtitle: e.target.value })} placeholder={t('catalog.svc.addonSubtitle')} aria-label={t('catalog.svc.addonSubtitle')} className="!w-auto min-w-40 flex-1" />
                      <AssetLinks assets={assets} value={o.assetIds} onChange={(assetIds) => patchOption(g, o.id, { assetIds })} wholeLabel={t('catalog.svc.wholeService')} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Button variant="secondary" size="md" className="justify-self-start" icon={<Plus className="size-4" />} onClick={() => patchGroup(g.id, { options: [...g.options, newOption()] })}>
              {t('catalog.svc.addAddon')}
            </Button>
          </section>
        )
      })}
      <Button variant={groups.length ? 'ghost' : 'primary'} className="justify-self-start" icon={<Plus className="size-4" />} onClick={addGroup}>
        {groups.length ? t('catalog.svc.addGroup') : t('catalog.svc.addAddon')}
      </Button>
    </div>
  )
}

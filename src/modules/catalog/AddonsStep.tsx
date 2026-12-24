import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { useT } from '@/i18n'
import { uuid } from '@/db/records'
import type { AddonGroup, AddonOption } from '@/db/types'
import { formatEUR } from '@/lib/pricing'
import { Button } from '@/ui/Button'
import { Input, Select } from '@/ui/Field'
import { Tag } from '@/ui/misc'
import { DoneButton, useOpenCard } from '@/ui/useOpenCard'
import { AmountInput, AssetLinks, AssetLinksPreview, AssetRail, EmptyHint, RowActions, StepIntro, SummaryButton, type OptionAsset, type RailValue } from './optionParts'

const matches = (assetIds: string[], v: RailValue) => v === null || (v === 'service' ? !assetIds.length : assetIds.includes(v))
const okAmount = (n: number) => Number.isFinite(n) && n >= 0

export const addonIncomplete = (o: AddonOption) => !o.name.trim() || !okAmount(o.pct ?? o.price)

/**
 * Paid extras. Pick a design icon, then add, copy, edit or delete what the client can buy
 * for it. Only the group or the option being edited is open; the rest is the finished list.
 */
export function AddonsStep({
  groups,
  onChange,
  assets,
  attempt,
}: {
  groups: AddonGroup[]
  onChange: (g: AddonGroup[]) => void
  assets: OptionAsset[]
  /** Grows at every refused save: opens the first incomplete option. */
  attempt: number
}) {
  const { t } = useT()
  const [sel, setSel] = useState<RailValue>(null)
  const { open, toggle, setOpen, cardRef } = useOpenCard()
  const all = groups.flatMap((g) => g.options)
  useEffect(() => {
    const bad = attempt ? all.find(addonIncomplete) : undefined
    if (bad) {
      setSel(null)
      setOpen(bad.id)
    }
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const linkTo = sel && sel !== 'service' ? [sel] : []
  const newOption = (): AddonOption => ({ id: uuid(), name: '', subtitle: '', price: 0, assetIds: linkTo })
  const patchGroup = (id: string, patch: Partial<AddonGroup>) => onChange(groups.map((g) => (g.id === id ? { ...g, ...patch } : g)))
  const patchOption = (g: AddonGroup, id: string, patch: Partial<AddonOption>) =>
    patchGroup(g.id, { options: g.options.map((o) => (o.id === id ? { ...o, ...patch } : o)) })
  const addGroup = () => {
    const option = newOption()
    const group: AddonGroup = {
      id: uuid(),
      title: groups.length ? '' : 'Add-ons',
      subtitle: groups.length ? '' : t('catalog.svc.addonsDefaultSubtitle'),
      choice: 'multiple',
      options: [option],
    }
    onChange([...groups, group])
    toggle(groups.length ? group.id : option.id)
  }
  const addOption = (g: AddonGroup) => {
    const option = newOption()
    patchGroup(g.id, { options: [...g.options, option] })
    toggle(option.id)
  }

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
        const shown = g.options.filter((o) => matches(o.assetIds, sel) || o.id === open)
        const choice = t(g.choice === 'single' ? 'catalog.svc.single' : 'catalog.svc.multiple')
        return (
          <section key={g.id} className="grid gap-2 rounded-2xl border border-line p-3 sm:p-4">
            <div ref={cardRef(g.id)} className="flex flex-wrap items-start gap-2">
              {open === g.id ? (
                <div className="grid min-w-48 flex-1 gap-2">
                  <Input autoFocus value={g.title} onChange={(e) => patchGroup(g.id, { title: e.target.value })} placeholder={t('catalog.svc.groupTitle')} aria-label={t('catalog.svc.groupTitle')} className="font-semibold" />
                  <Input value={g.subtitle} onChange={(e) => patchGroup(g.id, { subtitle: e.target.value })} placeholder={t('catalog.svc.groupSubtitle')} aria-label={t('catalog.svc.groupSubtitle')} />
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">{t('catalog.svc.choice')}:</span>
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
                    <span className="flex-1" />
                    <DoneButton onClick={() => toggle(null)} />
                  </div>
                </div>
              ) : (
                <SummaryButton onClick={() => toggle(g.id)} label={t('catalog.svc.editAria', { name: g.title || t('catalog.svc.groupTitle') })}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{g.title.trim() || 'Add-ons'}</span>
                    {g.subtitle && <span className="block text-xs text-ink-soft">{g.subtitle}</span>}
                  </span>
                  <span className="text-xs text-ink-soft">
                    {t('catalog.svc.choice')}: <strong className="font-semibold text-ink">{choice}</strong>
                  </span>
                </SummaryButton>
              )}
              <RowActions
                name={g.title}
                onDuplicate={() => onChange([...groups, { ...g, id: uuid(), options: g.options.map((o) => ({ ...o, id: uuid() })) }])}
                onDelete={() => onChange(groups.filter((x) => x.id !== g.id))}
              />
            </div>
            {shown.length > 0 && (
              <ul className="grid gap-1.5">
                {shown.map((o) => {
                  const actions = (
                    <RowActions
                      name={o.name}
                      onDuplicate={() => {
                        const i = g.options.indexOf(o)
                        patchGroup(g.id, { options: [...g.options.slice(0, i + 1), { ...o, id: uuid() }, ...g.options.slice(i + 1)] })
                      }}
                      onDelete={() => patchGroup(g.id, { options: g.options.filter((x) => x.id !== o.id) })}
                    />
                  )
                  if (open !== o.id)
                    return (
                      <li key={o.id} className="flex items-center gap-1 rounded-2xl bg-lavender-light/40 pr-1">
                        <SummaryButton onClick={() => toggle(o.id)} label={t('catalog.svc.editAria', { name: o.name || t('catalog.svc.unnamed') })}>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">{o.name.trim() || t('catalog.svc.unnamed')}</span>
                            {o.subtitle && <span className="block text-xs text-ink-soft">{o.subtitle}</span>}
                          </span>
                          {addonIncomplete(o) ? <Tag tone="rose">{t('catalog.svc.incomplete')}</Tag> : <AddonPriceText o={o} />}
                          <AssetLinksPreview ids={o.assetIds} assets={assets} />
                        </SummaryButton>
                        {actions}
                      </li>
                    )
                  const isPct = o.pct !== undefined
                  return (
                    <li key={o.id} ref={cardRef(o.id)} className="grid gap-2 rounded-2xl border border-soft-purple bg-lavender-light/40 p-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Input autoFocus value={o.name} onChange={(e) => patchOption(g, o.id, { name: e.target.value })} placeholder={t('catalog.svc.addonName')} aria-label={t('catalog.svc.addonName')} className="!w-auto min-w-40 flex-1 font-semibold" />
                        <AmountInput
                          key={isPct ? 'pct' : 'eur'}
                          value={o.pct ?? o.price}
                          onChange={(n) => patchOption(g, o.id, isPct ? { pct: n } : { price: n })}
                          suffix={isPct ? '%' : '€'}
                          label={t('catalog.svc.price')}
                          className="w-28"
                        />
                        <Select
                          className="!w-auto"
                          aria-label={t('catalog.svc.priceType')}
                          value={isPct ? 'pct' : 'amount'}
                          onChange={(e) => patchOption(g, o.id, e.target.value === 'pct' ? { pct: o.price, price: 0 } : { price: o.pct ?? 0, pct: undefined })}
                        >
                          <option value="amount">{t('catalog.svc.fixed')}</option>
                          <option value="pct">{t('catalog.svc.pctOfBase')}</option>
                        </Select>
                        {actions}
                      </div>
                      <div className="flex flex-wrap items-start gap-2">
                        <Input value={o.subtitle} onChange={(e) => patchOption(g, o.id, { subtitle: e.target.value })} placeholder={t('catalog.svc.addonSubtitle')} aria-label={t('catalog.svc.addonSubtitle')} className="!w-auto min-w-40 flex-1" />
                        <AssetLinks assets={assets} value={o.assetIds} onChange={(assetIds) => patchOption(g, o.id, { assetIds })} wholeLabel={t('catalog.svc.wholeService')} />
                        <DoneButton onClick={() => toggle(null)} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            <Button variant="secondary" size="md" className="justify-self-start" icon={<Plus className="size-4" />} onClick={() => addOption(g)}>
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

function AddonPriceText({ o }: { o: AddonOption }) {
  const { t } = useT()
  const n = o.pct ?? o.price
  return (
    <span className="shrink-0 text-sm font-semibold tabular-nums text-deep-purple">
      {!n ? t('catalog.svc.free') : o.pct !== undefined ? `+${o.pct}%` : `+${formatEUR(o.price)}`}
    </span>
  )
}

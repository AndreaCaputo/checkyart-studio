/** Step 2: what the client chose for the selected service (per asset, whole service, deliverables). */
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronDown, Minus, Plus, X } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import type {
  AddonGroup,
  ChosenAddon,
  ChosenCustomization,
  Customizable,
  OrderItem,
  QuantityDiscount,
  Service,
  ServiceSelection,
} from '@/db/types'
import { formatEUR, reachedDiscount } from '@/lib/pricing'
import {
  addonPrice,
  addonText,
  addonsForAsset,
  addonsForService,
  customizablesForAsset,
  itemChoicesText,
  patchSelection,
  setAddonQty,
  setCustomization,
  toggleAddon,
  toggleCustomization,
  togglePackage,
} from '@/lib/serviceOptions'
import { Input } from '@/ui/Field'
import { Tag, Thumb } from '@/ui/misc'
import { DoneButton, useOpenCard } from '@/ui/useOpenCard'
import { ColorChips } from './ChoiceViews'
import { nextDiscount, patchLine } from './logic'
import type { StepProps } from './wizardTypes'

const NEW_COLOR = '#B9A8EA'

type AddonEdit = (fn: (list: ChosenAddon[]) => ChosenAddon[]) => void
type CustomEdit = (fn: (list: ChosenCustomization[]) => ChosenCustomization[]) => void

const orphanAddons = (chosen: ChosenAddon[], groups: AddonGroup[]) =>
  chosen.filter((a) => !groups.some((g) => g.options.some((o) => o.id === a.optionId)))
const orphanCustomizations = (chosen: ChosenCustomization[], list: Customizable[]) =>
  chosen.filter((c) => !list.some((x) => x.id === c.customizableId))

export function ServiceChoices({ form, update, service }: StepProps & { service: Service }) {
  const { t, tp } = useT()
  const lines = form.items.filter((i) => i.serviceId === service.id)
  const ids = [...new Set(lines.flatMap((i) => (i.catalogItemId ? [i.catalogItemId] : [])))]
  const images = useLiveQuery(
    async () => new Map((await db.catalogItems.bulkGet(ids)).flatMap((a) => (a ? [[a.id, a.imageFileId] as const] : []))),
    [ids.join(',')],
  )
  const selection = form.serviceSelections?.find((x) => x.serviceId === service.id)
  if (!lines.length || !selection) return null

  // Every write starts from the latest form, never from what was rendered.
  const editLine = (id: string, fn: (it: OrderItem) => Partial<OrderItem>) =>
    update((f) => {
      const it = f.items.find((i) => i.id === id)
      return it ? { items: patchLine(f.items, id, fn(it)) } : {}
    })
  const editSelection = (fn: (s: ServiceSelection) => Partial<ServiceSelection>) =>
    update((f) => {
      const s = f.serviceSelections?.find((x) => x.serviceId === service.id)
      return s ? { serviceSelections: patchSelection(f.serviceSelections!, service.id, fn(s)) } : {}
    })

  const cards = lines.flatMap((line) => {
    const groups = addonsForAsset(service, line.catalogItemId)
    const customizables = customizablesForAsset(service, line.catalogItemId)
    if (!groups.length && !customizables.length && !line.addons?.length && !line.customizations?.length) return []
    // Repeated designs are separate lines: number them so the cards can be told apart.
    const same = line.catalogItemId ? lines.filter((l) => l.catalogItemId === line.catalogItemId) : [line]
    const copy = same.length > 1 ? `${same.indexOf(line) + 1}/${same.length}` : undefined
    return [{ line, groups, customizables, copy }]
  })

  const serviceGroups = addonsForService(service)
  const showServiceAddons = serviceGroups.length > 0 || selection.addons.length > 0
  const offered = service.packages ?? []
  const removedPackages = selection.packages.filter((p) => !offered.some((x) => x.id === p.packageId))
  const reached = reachedDiscount(selection.discounts, lines.length)
  const next = nextDiscount(selection.discounts, lines.length)
  if (!cards.length && !showServiceAddons && !offered.length && !removedPackages.length && !reached && !next) return null

  const off = (d: QuantityDiscount) => (d.type === 'pct' ? `−${d.value}%` : `−${formatEUR(d.value)}`)

  return (
    <section className="mt-6 border-t border-line pt-5 grid gap-5" aria-label={t('commissions.choices.title')}>
      <div>
        <h3 className="font-semibold">{t('commissions.choices.title')}</h3>
        <p className="text-xs text-ink-soft">{t('commissions.choices.hint')}</p>
        {(reached || next) && (
          <p className="mt-2 flex flex-wrap gap-1.5">
            {reached && <Tag tone="mint">{t('commissions.choices.discountReached', { assets: tp('commissions.assetCount', lines.length), off: off(reached) })}</Tag>}
            {next && <Tag tone="butter">{tp('commissions.choices.discountNext', next.minQty - lines.length, { off: off(next) })}</Tag>}
          </p>
        )}
      </div>

      {cards.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2 items-start">
          {cards.map(({ line, groups, customizables, copy }) => (
            <AssetCard
              key={line.id}
              line={line}
              copy={copy}
              imageId={line.catalogItemId ? images?.get(line.catalogItemId) : undefined}
              initialOpen={cards.length <= 4}
            >
              <AddonPicker
                groups={groups}
                base={line.unitPrice}
                chosen={line.addons ?? []}
                onChange={(fn) => editLine(line.id, (it) => ({ addons: fn(it.addons ?? []) }))}
              />
              <Customizations
                list={customizables}
                chosen={line.customizations ?? []}
                onChange={(fn) => editLine(line.id, (it) => ({ customizations: fn(it.customizations ?? []) }))}
              />
            </AssetCard>
          ))}
        </ul>
      )}

      {showServiceAddons && (
        <div className="grid gap-3">
          <h4 className="text-sm font-semibold">{t('commissions.choices.serviceAddons')}</h4>
          <AddonPicker groups={serviceGroups} base={service.price ?? 0} chosen={selection.addons} onChange={(fn) => editSelection((s) => ({ addons: fn(s.addons) }))} />
        </div>
      )}

      {(offered.length > 0 || removedPackages.length > 0) && (
        <div className="grid gap-2">
          <h4 className="text-sm font-semibold">{t('commissions.choices.packages')}</h4>
          <ul className="grid gap-2">
            {offered.map((p) => {
              const chosen = selection.packages.find((x) => x.packageId === p.id)
              const price = chosen ? chosen.price : p.price
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={!!chosen}
                    onClick={() => editSelection((s) => ({ packages: togglePackage(s.packages, p) }))}
                    className={`w-full min-h-11 flex items-start justify-between gap-3 rounded-2xl border-2 px-3 py-2.5 text-left transition-colors ${
                      chosen ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                        {p.name}
                        {p.included && <Tag tone="mint">{t('commissions.choices.included')}</Tag>}
                      </span>
                      {p.description && <span className="block text-xs text-ink-soft">{p.description}</span>}
                      <span className="block text-xs text-ink-soft">{tp('commissions.choices.files', (chosen ?? p).files.length)}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-deep-purple">
                      {price ? `+${formatEUR(price)}` : t('commissions.choices.free')}
                    </span>
                  </button>
                </li>
              )
            })}
            {removedPackages.map((p) => (
              <Removed
                key={p.packageId}
                label={p.name}
                price={p.price}
                onRemove={() => editSelection((s) => ({ packages: s.packages.filter((x) => x.packageId !== p.packageId) }))}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function AssetCard({
  line,
  copy,
  imageId,
  initialOpen,
  children,
}: {
  line: OrderItem
  copy?: string
  imageId?: string
  initialOpen: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(initialOpen)
  const summary = itemChoicesText(line)
  return (
    <li className="rounded-2xl border border-line bg-surface min-w-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="w-full min-h-11 flex items-center gap-3 p-2 pr-3 text-left">
        <Thumb fileId={imageId} className="size-14 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[11px] font-semibold text-deep-purple">
            {line.code}
            {copy && ` · ${copy}`}
          </span>
          <span className="block text-sm font-semibold leading-snug">{line.name}</span>
          {!open && summary && <span className="block truncate text-xs text-ink-soft">{summary}</span>}
        </span>
        <ChevronDown className={`size-5 shrink-0 text-ink-soft transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="grid gap-4 border-t border-line p-3">{children}</div>}
    </li>
  )
}

/** Add-on groups as tappable rows; chosen ones that are no longer offered can still be removed. */
function AddonPicker({ groups, base, chosen, onChange }: { groups: AddonGroup[]; base: number; chosen: ChosenAddon[]; onChange: AddonEdit }) {
  const { t } = useT()
  const orphans = orphanAddons(chosen, groups)
  return (
    <>
      {groups.map((g) => (
        <fieldset key={g.id} className="min-w-0">
          <legend className="text-sm font-semibold">{g.title}</legend>
          {g.subtitle && <p className="text-xs text-ink-soft">{g.subtitle}</p>}
          <ul className="mt-1.5 grid gap-1.5">
            {g.options.map((o) => {
              const sel = chosen.find((a) => a.optionId === o.id)
              const price = sel ? sel.price : addonPrice(o, base)
              return (
                <li key={o.id} className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={!!sel}
                    onClick={() => onChange((list) => toggleAddon(list, g, o, base))}
                    className={`min-h-11 flex-1 min-w-40 flex items-center justify-between gap-3 rounded-xl border-2 px-3 py-1.5 text-left transition-colors ${
                      sel ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{o.name}</span>
                      {o.subtitle && <span className="block text-xs text-ink-soft">{o.subtitle}</span>}
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-deep-purple">{price ? `+${formatEUR(price)}` : t('commissions.choices.free')}</span>
                  </button>
                  {sel && (g.choice === 'multiple' || sel.qty > 1) && (
                    <span className="flex items-center rounded-full border border-line bg-surface">
                      <button type="button" aria-label={t('commissions.assets.removeOne', { name: o.name })} onClick={() => onChange((list) => setAddonQty(list, o.id, sel.qty - 1))} className="grid place-items-center size-11 rounded-full hover:bg-rose hover:text-rose-ink">
                        <Minus className="size-4" />
                      </button>
                      <span className="min-w-6 text-center text-sm font-bold tabular-nums">{sel.qty}</span>
                      <button type="button" aria-label={t('commissions.assets.addAnother', { name: o.name })} onClick={() => onChange((list) => setAddonQty(list, o.id, sel.qty + 1))} className="grid place-items-center size-11 rounded-full hover:bg-lavender-light">
                        <Plus className="size-4" />
                      </button>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </fieldset>
      ))}
      {orphans.length > 0 && (
        <ul className="grid gap-1.5">
          {orphans.map((a) => (
            <Removed
              key={a.optionId}
              label={addonText(a)}
              price={a.price * a.qty}
              onRemove={() => onChange((list) => list.filter((x) => x.optionId !== a.optionId))}
            />
          ))}
        </ul>
      )}
    </>
  )
}

/**
 * Compact rows, one per change the service allows. Picking one opens its details; a click
 * outside goes back to the list, where the picked rows show what the client chose.
 */
function Customizations({ list, chosen, onChange }: { list: Customizable[]; chosen: ChosenCustomization[]; onChange: CustomEdit }) {
  const { t } = useT()
  const orphans = orphanCustomizations(chosen, list)
  const { open, toggle, cardRef } = useOpenCard()
  return (
    <>
      {list.length > 0 && <p className="-mb-2 text-sm font-semibold">{t('commissions.choices.customTitle')}</p>}
      {list.length > 0 && (
      <ul className="grid gap-1.5">
      {list.map((c) => {
        const cur = chosen.find((x) => x.customizableId === c.id)
        const colors = cur?.colors ?? []
        const setColors = (fn: (old: string[]) => string[]) =>
          onChange((all) => setCustomization(all, c, { colors: fn(all.find((x) => x.customizableId === c.id)?.colors ?? []) }))
        if (open !== c.id || !cur) {
          const details = cur?.value.trim()
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={!!cur}
                onClick={() => {
                  if (!cur) onChange((all) => toggleCustomization(all, c))
                  toggle(c.id)
                }}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl border-2 px-3 py-1.5 text-left transition-colors ${
                  cur ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{c.name}</span>
                  {cur && (
                    <span className="block break-words text-xs text-ink-soft">
                      {details || (!colors.length && t('commissions.choices.customNoDetails'))} <ColorChips colors={colors} />
                    </span>
                  )}
                </span>
                {cur ? <Check className="size-4 shrink-0 text-deep-purple" /> : <Plus className="size-4 shrink-0 text-ink-soft" />}
              </button>
            </li>
          )
        }
        return (
          <li key={c.id} ref={cardRef(c.id)} className="grid gap-1.5 min-w-0 rounded-xl border-2 border-deep-purple p-3">
            <p className="text-sm font-semibold">{c.name}</p>
            {c.note && <p className="text-xs text-ink-soft">{c.note}</p>}
            <Input
              autoFocus
              aria-label={t('commissions.choices.customValueAria', { name: c.name })}
              placeholder={t('commissions.choices.customPlaceholder')}
              value={cur?.value ?? ''}
              onChange={(e) => {
                const value = e.target.value
                onChange((all) => setCustomization(all, c, { value }))
              }}
            />
            {(!!c.maxColors || colors.length > 0) && (
              <div className="flex flex-wrap items-center gap-2">
                {colors.map((hex, i) => (
                  <span key={i} className="flex items-center gap-1.5 rounded-full border border-line bg-surface pl-1.5">
                    <input
                      type="color"
                      aria-label={t('commissions.choices.colorAria', { name: c.name, n: i + 1 })}
                      value={hex.toLowerCase()}
                      onChange={(e) => {
                        const v = e.target.value.toUpperCase()
                        setColors((old) => old.map((x, j) => (j === i ? v : x)))
                      }}
                      className="size-11 cursor-pointer rounded-lg bg-transparent"
                    />
                    <span className="font-mono text-xs">{hex}</span>
                    <button
                      type="button"
                      aria-label={t('commissions.choices.removeColorAria', { hex })}
                      onClick={() => setColors((old) => old.filter((_, j) => j !== i))}
                      className="grid place-items-center size-11 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink"
                    >
                      <X className="size-4" />
                    </button>
                  </span>
                ))}
                {colors.length < (c.maxColors ?? 0) && (
                  <button
                    type="button"
                    onClick={() => setColors((old) => [...old, NEW_COLOR])}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-lavender-light px-4 text-sm font-semibold text-deep-purple hover:bg-lavender"
                  >
                    <Plus className="size-4" /> {t('commissions.choices.addColor', { n: colors.length, max: c.maxColors! })}
                  </button>
                )}
              </div>
            )}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  onChange((all) => all.filter((x) => x.customizableId !== c.id))
                  toggle(null)
                }}
                className="min-h-11 rounded-full px-3 text-sm font-semibold text-rose-ink hover:bg-rose/50"
              >
                {t('commissions.remove')}
              </button>
              <DoneButton onClick={() => toggle(null)} />
            </div>
          </li>
        )
      })}
      </ul>
      )}
      {orphans.length > 0 && (
        <ul className="grid gap-1.5">
          {orphans.map((c) => (
            <Removed
              key={c.customizableId}
              label={
                <>
                  {c.name}: {c.value} <ColorChips colors={c.colors} />
                </>
              }
              onRemove={() => onChange((all) => all.filter((x) => x.customizableId !== c.customizableId))}
            />
          ))}
        </ul>
      )}
    </>
  )
}

/** A choice kept in the order although the service no longer offers it. */
function Removed({ label, price, onRemove }: { label: React.ReactNode; price?: number; onRemove: () => void }) {
  const { t } = useT()
  return (
    <li className="flex items-center gap-2 rounded-xl bg-butter/60 pl-3 text-sm text-butter-ink">
      <span className="min-w-0 flex-1 py-1.5">
        <span className="block break-words">{label}</span>
        <span className="block text-xs">{t('commissions.choices.noLongerOffered')}</span>
      </span>
      {price !== undefined && <span className="shrink-0 font-semibold tabular-nums">{formatEUR(price)}</span>}
      <button type="button" aria-label={t('commissions.remove')} onClick={onRemove} className="grid place-items-center size-11 shrink-0 rounded-full hover:bg-rose hover:text-rose-ink">
        <X className="size-4" />
      </button>
    </li>
  )
}

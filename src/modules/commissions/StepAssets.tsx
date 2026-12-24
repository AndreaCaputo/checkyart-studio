import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ImagePlus, Minus, Plus, Search, Trash2, X } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import {
  CATEGORY_KIND_LABEL,
  SERVICE_STATUS_LABEL,
  type CatalogItem,
  type CategoryKind,
  type OrderItem,
  type Service,
} from '@/db/types'
import { effectiveStatus, queueByService, type ServiceQueue } from '@/lib/queue'
import { serviceKind } from '@/lib/serviceOptions'
import { formatEUR } from '@/lib/pricing'
import { Input } from '@/ui/Field'
import { EmptyState, Tag, Thumb } from '@/ui/misc'
import { addServiceLine, countOf, freeLine, lineFromAsset, patchLine, removeLine, removeOne } from './logic'
import { ServiceChoices } from './ServiceChoices'
import type { StepProps } from './wizardTypes'

/** Pseudo-service for free-form custom lines when no custom service exists/fits. */
const NO_SERVICE = '__none'

/**
 * Step 2: YCH | CUSTOM switch → services (wide rows, in the artist's order) → asset grid.
 * Everything goes into one cart: switching service or category never clears it.
 */
export function StepAssets({ form, update }: StepProps) {
  const { t } = useT()
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [])
  const services = useLiveQuery(() => db.services.toArray(), [])
  const orders = useLiveQuery(() => db.orders.toArray(), [])
  const lastKind = form.items.at(-1)?.kind
  const [mode, setMode] = useState<CategoryKind>(lastKind ?? 'ych')
  const [serviceId, setServiceId] = useState<string | undefined>(form.items.at(-1)?.serviceId)

  const catById = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])
  // A service already in the cart stays listed even if it is now a draft or archived.
  const cartServiceIds = [...new Set(form.items.flatMap((i) => (i.serviceId ? [i.serviceId] : [])))].join(',')
  const visible = useMemo(() => {
    const cats = categories ?? []
    const catOf = new Map(cats.map((c) => [c.id, c]))
    const order = new Map(cats.map((c, i) => [c.id, i]))
    const archived = new Set(cats.filter((c) => c.archived).map((c) => c.id))
    const cart = new Set(cartServiceIds.split(','))
    return (services ?? [])
      .filter(
        (s) =>
          order.has(s.categoryId) &&
          serviceKind(s, catOf.get(s.categoryId)) === mode &&
          (cart.has(s.id) || (!archived.has(s.categoryId) && (s.status === 'open' || s.status === 'waitlist' || s.status === 'closed'))),
      )
      .sort((a, b) => order.get(a.categoryId)! - order.get(b.categoryId)! || a.sortOrder - b.sortOrder)
  }, [categories, services, mode, cartServiceIds])
  const queue = useMemo(() => queueByService(services ?? [], orders ?? []), [services, orders])

  // Keep a valid selection for the current mode.
  useEffect(() => {
    if (!services || !categories) return
    const ok = serviceId === NO_SERVICE ? mode === 'custom' : visible.some((s) => s.id === serviceId)
    if (!ok) setServiceId(visible[0]?.id ?? (mode === 'custom' ? NO_SERVICE : undefined))
  }, [mode, visible, serviceId, services, categories])

  const service = visible.find((s) => s.id === serviceId)
  const inCart = (sid: string | undefined) => form.items.filter((i) => i.serviceId === sid).length
  const modeCount = (k: CategoryKind) => form.items.filter((i) => i.kind === k).length

  return (
    <section className="card p-5 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-semibold">{t('commissions.step.assets')}</h2>
          <p className="text-sm text-ink-soft">{t('commissions.assets.hint')}</p>
        </div>
        <div role="tablist" aria-label={t('commissions.assets.macroCategory')} className="inline-flex rounded-full bg-canvas p-1 border border-line">
          {(['ych', 'custom'] as CategoryKind[]).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={mode === k}
              onClick={() => setMode(k)}
              className={`min-h-11 px-6 rounded-full text-sm font-bold uppercase tracking-wider transition-colors ${
                mode === k ? 'bg-deep-purple text-on-accent shadow' : 'text-ink-soft hover:text-deep-purple'
              }`}
            >
              {CATEGORY_KIND_LABEL[k]}
              {modeCount(k) > 0 && (
                <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${mode === k ? 'bg-deep-purple-dark' : 'bg-lavender text-deep-purple'}`}>
                  {modeCount(k)}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      <div className="grid xl:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] gap-5 items-start">
        <ul className="grid gap-2" aria-label={t('commissions.assets.services')}>
          {services === undefined ? (
            <li className="text-sm text-ink-soft">{t('common.loading')}</li>
          ) : (
            <>
              {visible.map((s) => (
                <ServiceRow
                  key={s.id}
                  service={s}
                  categoryName={catById.get(s.categoryId)?.name ?? ''}
                  selected={s.id === serviceId}
                  count={inCart(s.id)}
                  queue={queue.get(s.id)}
                  onSelect={() => setServiceId(s.id)}
                />
              ))}
              {mode === 'custom' && (
                <li>
                  <button
                    type="button"
                    onClick={() => setServiceId(NO_SERVICE)}
                    className={`w-full rounded-2xl border-2 border-dashed px-4 py-3 text-left text-sm transition-colors ${
                      serviceId === NO_SERVICE ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'
                    }`}
                  >
                    <span className="font-semibold">{t('commissions.assets.customNoService')}</span>
                    <span className="block text-xs text-ink-soft">{t('commissions.assets.customNoServiceSub')}</span>
                  </button>
                </li>
              )}
              {!visible.length && (
                <li className="text-sm text-ink-soft bg-canvas rounded-2xl p-4">
                  {t('commissions.assets.noOpenService', { kind: CATEGORY_KIND_LABEL[mode] })}{' '}
                  <a href="#/catalog/services" className="font-semibold text-deep-purple underline">
                    {t('commissions.assets.manageServices')}
                  </a>
                </li>
              )}
            </>
          )}
        </ul>

        <div className="min-w-0">
          {serviceId === NO_SERVICE ? (
            <FreeLines form={form} update={update} service={undefined} />
          ) : service ? (
            <ServiceAssets form={form} update={update} service={service} kind={mode} />
          ) : null}
        </div>
      </div>
      {service && serviceId !== NO_SERVICE && <ServiceChoices key={service.id} form={form} update={update} service={service} />}
    </section>
  )
}

function ServiceRow({
  service: s,
  categoryName,
  selected,
  count,
  queue,
  onSelect,
}: {
  service: Service
  categoryName: string
  selected: boolean
  count: number
  queue?: ServiceQueue
  onSelect: () => void
}) {
  const { t } = useT()
  // No cover: show the first design, as the services list does.
  const firstImage = useLiveQuery(
    async () => (s.coverFileId ? undefined : (await db.catalogItems.bulkGet(s.catalogItemIds)).find((a) => a?.imageFileId)?.imageFileId),
    [s.id, s.coverFileId, s.catalogItemIds.join(',')],
  )
  const { status, auto, reason } = effectiveStatus(s, queue)
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={`w-full flex items-center gap-3 rounded-2xl border-2 p-2 pr-3 text-left transition-colors ${
          selected ? 'border-deep-purple bg-lavender-light shadow-sm' : 'border-line bg-surface hover:border-soft-purple'
        }`}
      >
        <Thumb fileId={s.coverFileId ?? firstImage} className="w-24 aspect-video shrink-0 rounded-xl" fit="cover" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">{s.name}</span>
          <span className="block text-xs text-ink-soft">
            {categoryName} · {s.price !== undefined ? t('commissions.assets.pricePerAsset', { price: formatEUR(s.price) }) : t('commissions.assets.freePrice')}
          </span>
          <span className="mt-1 flex flex-wrap gap-1">
            {status !== 'open' && (
              <span title={reason ? t(reason === 'timer' ? 'commissions.assets.timerStatus' : 'commissions.assets.autoStatus') : undefined}>
                <Tag tone="butter">
                  {SERVICE_STATUS_LABEL[status]}
                  {auto && ` · ${t('commissions.assets.auto')}`}
                </Tag>
              </span>
            )}
            {queue?.slots !== undefined && (
              <Tag tone={queue.full ? 'rose' : 'mint'}>{queue.full ? t('commissions.assets.slotsFull') : t('commissions.assets.slots', { free: queue.free ?? 0, slots: queue.slots })}</Tag>
            )}
            {!!queue?.waiting && <Tag tone="sky">{t('commissions.assets.waiting', { n: queue.waiting })}</Tag>}
          </span>
        </span>
        {count > 0 && (
          <span className="grid place-items-center min-w-7 h-7 px-1.5 rounded-full bg-deep-purple text-on-accent text-xs font-bold">{count}</span>
        )}
      </button>
    </li>
  )
}

function ServiceAssets({ form, update, service, kind }: StepProps & { service: Service; kind: CategoryKind }) {
  const { t } = useT()
  const [q, setQ] = useState('')
  const assets = useLiveQuery(
    async () =>
      (await db.catalogItems.bulkGet(service.catalogItemIds)).filter((a): a is CatalogItem => !!a && a.status === 'active'),
    [service.id, service.catalogItemIds.join(',')],
  )
  const shown = (assets ?? []).filter((a) => !q || `${a.code} ${a.name}`.toLowerCase().includes(q.toLowerCase()))
  const add = (a: CatalogItem) => {
    const line = lineFromAsset(a, service, kind)
    update((f) => addServiceLine(f, line, service))
  }
  const sub = (a: CatalogItem) => update((f) => ({ items: removeOne(f.items, a.id, service.id) }))

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="font-semibold">
          {service.name}{' '}
          <span className="text-ink-soft font-normal text-sm">{t('commissions.assets.designCount', { n: assets?.length ?? 0 })}</span>
        </h3>
        {(assets?.length ?? 0) > 8 && (
          <label className="relative">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('commissions.assets.searchDesigns')} className="pl-9 h-10 w-52" aria-label={t('commissions.assets.searchDesignsAria')} />
          </label>
        )}
      </div>

      {assets && assets.length === 0 ? (
        kind === 'custom' ? (
          <FreeLines form={form} update={update} service={service} compact />
        ) : (
          <EmptyState
            icon={ImagePlus}
            title={t('commissions.assets.noDesigns')}
            description={t('commissions.assets.noDesignsHint')}
            action={
              <a href="#/catalog/services" className="text-sm font-semibold text-deep-purple underline">
                {t('commissions.assets.openServices')}
              </a>
            }
          />
        )
      ) : (
        <>
          <p className="text-xs text-ink-soft mb-2">{t('commissions.assets.tapToAdd')}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
            {shown.map((a) => {
              const n = countOf(form.items, a.id, service.id)
              return (
                <div
                  key={a.id}
                  className={`relative rounded-2xl border-2 p-2 transition-all ${
                    n ? 'border-deep-purple bg-lavender-light shadow-md' : 'border-line bg-surface hover:border-soft-purple'
                  }`}
                >
                  <button type="button" onClick={() => add(a)} className="block w-full text-left" aria-label={t('commissions.assets.add', { name: a.name })}>
                    <Thumb fileId={a.imageFileId} className="w-full aspect-square" />
                    <span className="block px-1 pt-2">
                      <span className="block font-mono text-[11px] text-deep-purple font-semibold">{a.code}</span>
                      <span className="block text-sm font-semibold leading-snug">{a.name}</span>
                    </span>
                  </button>
                  {n > 0 && (
                    <div className="mt-2 flex items-center justify-between rounded-full bg-surface border border-line">
                      <button type="button" aria-label={t('commissions.assets.removeOne', { name: a.name })} onClick={() => sub(a)} className="grid place-items-center size-10 rounded-full hover:bg-rose hover:text-rose-ink">
                        <Minus className="size-4" />
                      </button>
                      <span className="text-sm font-bold tabular-nums whitespace-nowrap">× {n}</span>
                      <button type="button" aria-label={t('commissions.assets.addAnother', { name: a.name })} onClick={() => add(a)} className="grid place-items-center size-10 rounded-full hover:bg-lavender-light">
                        <Plus className="size-4" />
                      </button>
                    </div>
                  )}
                  {n > 0 && (
                    <span className="absolute top-3 right-3 grid place-items-center size-7 rounded-full bg-deep-purple text-on-accent">
                      <Check className="size-4" />
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          {kind === 'custom' && (
            <div className="mt-5">
              <FreeLines form={form} update={update} service={service} compact />
            </div>
          )}
        </>
      )}
      {service.assetType === 'badge' && <BadgeTiers form={form} update={update} serviceId={service.id} />}
    </div>
  )
}

/** Free-form custom expressions (name typed by the artist) for one service. */
function FreeLines({ form, update, service, compact }: StepProps & { service: Service | undefined; compact?: boolean }) {
  const { t } = useT()
  const [name, setName] = useState('')
  const [type, setType] = useState<'emote' | 'badge'>('emote')
  const assetType = service?.assetType ?? type
  const lines = form.items.filter((i) => !i.catalogItemId && i.serviceId === service?.id)
  const add = () => {
    const n = name.trim() || t(assetType === 'badge' ? 'commissions.free.defaultBadge' : 'commissions.free.defaultEmote', { n: lines.length + 1 })
    const line = freeLine(service, 'custom', assetType, n)
    update((f) => addServiceLine(f, line, service))
    setName('')
  }
  return (
    <div>
      {!compact && <h3 className="font-semibold mb-1">{service?.name ?? t('commissions.assets.customNoService')}</h3>}
      <p className="text-xs text-ink-soft mb-2">{t('commissions.free.hint')}</p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('commissions.free.placeholder')} className="flex-1 min-w-48" aria-label={t('commissions.free.newAria')} />
        {!service && (
          <select value={type} onChange={(e) => setType(e.target.value as 'emote' | 'badge')} className="h-11 rounded-xl border border-line bg-surface px-3 text-sm" aria-label={t('commissions.free.type')}>
            <option value="emote">{t('commissions.free.emote')}</option>
            <option value="badge">{t('commissions.free.badge')}</option>
          </select>
        )}
        <button type="submit" className="inline-flex items-center gap-1.5 h-11 px-4 rounded-full bg-lavender text-deep-purple font-semibold text-sm hover:bg-deep-purple hover:text-on-accent">
          <Plus className="size-4" /> {t('common.add')}
        </button>
      </form>
      {lines.length > 0 && (
        <ol className="grid gap-2 mt-3">
          {lines.map((it) => (
            <LineEditor key={it.id} line={it} update={update} />
          ))}
        </ol>
      )}
    </div>
  )
}

function LineEditor({ line, update }: { line: OrderItem; update: StepProps['update'] }) {
  const { t } = useT()
  return (
    <li className="grid grid-cols-[3rem_1fr_auto] sm:grid-cols-[3rem_1fr_1.2fr_auto] gap-2 items-center bg-canvas rounded-2xl p-2">
      <span className="font-mono text-xs font-semibold text-deep-purple text-center">{line.code}</span>
      <Input aria-label={t('common.name')} value={line.name} onChange={(e) => update((f) => ({ items: patchLine(f.items, line.id, { name: e.target.value }) }))} />
      <Input
        aria-label={t('common.notes')}
        placeholder={t('common.notes')}
        value={line.notes}
        onChange={(e) => update((f) => ({ items: patchLine(f.items, line.id, { notes: e.target.value }) }))}
        className="max-sm:col-start-2 max-sm:row-start-2"
      />
      <button type="button" aria-label={t('commissions.remove')} onClick={() => update((f) => ({ items: removeLine(f.items, line.id) }))} className="grid place-items-center size-10 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink max-sm:row-start-1 max-sm:col-start-3">
        <Trash2 className="size-4" />
      </button>
    </li>
  )
}

/** Badge services: tier and variant per badge in the cart, in progression order. */
function BadgeTiers({ form, update, serviceId }: StepProps & { serviceId: string }) {
  const { t } = useT()
  const lines = form.items.filter((i) => i.serviceId === serviceId && i.catalogItemId)
  if (!lines.length) return null
  return (
    <div className="mt-5">
      <h3 className="font-semibold mb-2">{t('commissions.tiers.title')}</h3>
      <ol className="grid gap-2">
        {lines.map((it) => (
          <li key={it.id} className="grid grid-cols-[4.5rem_1fr_1fr_auto] gap-2 items-center bg-canvas rounded-2xl p-2">
            <span className="font-mono text-xs font-semibold text-deep-purple text-center">{it.code}</span>
            <Input aria-label={t('commissions.tiers.tier')} placeholder={t('commissions.tiers.tierPlaceholder')} value={it.tier ?? ''} onChange={(e) => update((f) => ({ items: patchLine(f.items, it.id, { tier: e.target.value }) }))} />
            <Input aria-label={t('commissions.tiers.variant')} placeholder={t('commissions.tiers.variant')} value={it.variant ?? ''} onChange={(e) => update((f) => ({ items: patchLine(f.items, it.id, { variant: e.target.value }) }))} />
            <button type="button" aria-label={t('commissions.remove')} onClick={() => update((f) => ({ items: removeLine(f.items, it.id) }))} className="grid place-items-center size-10 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink">
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

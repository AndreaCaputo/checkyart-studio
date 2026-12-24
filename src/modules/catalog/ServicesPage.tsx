import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, Copy, FolderInput, Layers, Plus, Settings2, Trash2, Users } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { validatePrefix } from '@/db/codes'
import { keepsTimer, servicesRepo } from '@/db/repos'
import { ASSET_TYPE_LABEL, FINISHED_STATUSES, SERVICE_STATUS_LABEL, type CatalogItem, type Order, type Service, type ServiceCategory, type ServiceStatus, type ServiceTimer } from '@/db/types'
import { formatLocalTime } from '@/lib/time'
import { effectiveStatus, foldTimer, queueByService, type ServiceQueue } from '@/lib/queue'
import { useNow } from '@/lib/useNow'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Select } from '@/ui/Field'
import { EmptyState, Tag } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { resolveCategoryParam, servicesOfCategory } from './assets'
import { CategoryManager } from './CategoryManager'
import { fromPrice } from './naming'
import { reorderSubset } from './order'
import { DragHandle, Menu, ServiceCover, STATUS_TONE } from './parts'
import { useSortable } from './useSortable'

/** Services grouped by macro-category, VGen-style rows with drag & drop order. */
export function ServicesPage() {
  const { t, tp } = useT()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [])
  const services = useLiveQuery(() => db.services.toArray(), [], [] as Service[])
  const orders = useLiveQuery(() => db.orders.toArray(), [], [] as Order[])
  const items = useLiveQuery(() => db.catalogItems.toArray(), [], [] as CatalogItem[])
  const [managing, setManaging] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [optimistic, setOptimistic] = useState<string[] | null>(null)
  const [deleting, setDeleting] = useState<Service>()
  const [busy, setBusy] = useState(false)

  const activeCats = useMemo(() => (categories ?? []).filter((c) => !c.archived), [categories])
  const catId = resolveCategoryParam(params.get('category'), categories ?? []) ?? activeCats[0]?.id
  const category = categories?.find((c) => c.id === catId)
  const setCat = (id: string) => {
    setOptimistic(null)
    setParams({ category: id }, { replace: true })
  }

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of services) if (s.status !== 'archived') m.set(s.categoryId, (m.get(s.categoryId) ?? 0) + 1)
    return m
  }, [services])
  const queue = useMemo(() => queueByService(services, orders), [services, orders])
  const imgOf = useMemo(() => new Map(items.map((i) => [i.id, i.imageFileId])), [items])

  const inCat = useMemo(() => (catId ? servicesOfCategory(services, catId) : []), [services, catId])
  const liveVisible = inCat.filter((s) => s.status !== 'archived')
  const archived = inCat.filter((s) => s.status === 'archived')
  const liveIds = liveVisible.map((s) => s.id)
  const visibleIds = optimistic && optimistic.length === liveIds.length && optimistic.every((x) => liveIds.includes(x)) ? optimistic : liveIds
  const byId = new Map(inCat.map((s) => [s.id, s]))

  // Drop the optimistic order once the DB reflects it.
  useEffect(() => {
    if (optimistic && optimistic.join() === liveIds.join()) setOptimistic(null)
  }, [optimistic, liveIds.join()])

  const sortable = useSortable(visibleIds, (next) => {
    setOptimistic(next)
    void servicesRepo.reorder(reorderSubset(inCat.map((s) => s.id), next)).catch(() => {
      setOptimistic(null)
      toast(t('catalog.services.orderNotSaved'), 'error')
    })
  })

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn()
      toast(ok)
    } catch (e) {
      toast(e instanceof Error ? e.message : t('catalog.services.opFailed'), 'error')
    }
  }

  const restore = async (s: Service) => {
    const err = await validatePrefix(s.prefix, { serviceId: s.id })
    if (err) {
      toast(t('catalog.services.restoreBadPrefix', { err }), 'error')
      navigate(`/catalog/services/${s.id}`)
      return
    }
    await run(() => servicesRepo.setStatus(s.id, 'draft'), t('catalog.services.restoredDraft', { name: s.name }))
  }

  const doDelete = async () => {
    if (!deleting) return
    setBusy(true)
    await run(() => servicesRepo.remove(deleting.id), t('catalog.services.deleted'))
    setBusy(false)
    setDeleting(undefined)
  }

  // Commissions still being worked on protect their service: archive only.
  const inUse = deleting ? orders.filter((o) => !FINISHED_STATUSES.includes(o.status) && o.items.some((i) => i.serviceId === deleting.id)) : []
  const canArchive = !!deleting && deleting.status !== 'archived'

  if (!categories) return <p className="text-sm text-ink-soft">{t('common.loading')}</p>

  const rowProps = (s: Service) => ({
    service: s,
    queue: queue.get(s.id),
    fallbackFileId: imgOf.get(s.catalogItemIds.find((id) => imgOf.get(id)) ?? ''),
    categories: activeCats,
    categoryName: categories.find((c) => c.id === s.categoryId)?.name,
    onStatus: (st: ServiceStatus) =>
      run(() => servicesRepo.setStatus(s.id, st), `${s.name}: ${SERVICE_STATUS_LABEL[st]}${foldTimer(s).timer && !keepsTimer(s, st) ? ` · ${t('catalog.svc.timerCleared')}` : ''}`),
    onDuplicate: () => run(() => servicesRepo.duplicate(s.id), t('catalog.services.duplicated', { name: s.name })),
    onMove: (c: ServiceCategory) => run(() => servicesRepo.moveToCategory(s.id, c.id), t('catalog.services.movedTo', { name: c.name })),
    onArchive: () => run(() => servicesRepo.setStatus(s.id, 'archived'), t('catalog.services.archivedToast', { name: s.name })),
    onRestore: () => restore(s),
    onDelete: () => setDeleting(s),
  })

  return (
    <div className="grid gap-6">
      {/* Category tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={t('catalog.services.categories')} className="flex flex-wrap gap-2 flex-1">
          {activeCats.map((c) => (
            <button
              key={c.id}
              role="tab"
              type="button"
              aria-selected={c.id === catId}
              onClick={() => setCat(c.id)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 min-h-11 text-sm font-bold tracking-wide transition-colors ${
                c.id === catId ? 'bg-deep-purple border-deep-purple text-on-accent shadow-sm' : 'bg-surface border-line text-ink-soft hover:border-soft-purple hover:text-deep-purple'
              }`}
            >
              ({c.name.toUpperCase()})
              <span className={`rounded-full px-2 text-xs tabular-nums ${c.id === catId ? 'bg-deep-purple-dark' : 'bg-lavender-light text-deep-purple'}`}>{counts.get(c.id) ?? 0}</span>
            </button>
          ))}
          {category?.archived && (
            <span className="inline-flex items-center rounded-full border border-dashed border-line px-4 min-h-11 text-sm font-bold text-ink-soft">
              ({category.name.toUpperCase()}) · {t('catalog.services.categoryArchived')}
            </span>
          )}
        </div>
        <Button variant="ghost" icon={<Settings2 className="size-4" />} onClick={() => setManaging(true)}>
          {t('catalog.services.manageCategories')}
        </Button>
        <Button icon={<Plus className="size-4" />} disabled={!catId} onClick={() => navigate(`/catalog/services/new?category=${catId}`)}>
          {t('catalog.services.newService')}
        </Button>
      </div>

      {!catId ? (
        <EmptyState
          icon={Layers}
          title={t('catalog.services.noCategoryTitle')}
          description={t('catalog.services.noCategoryDescription')}
          action={<Button onClick={() => setManaging(true)}>{t('catalog.services.manageCategories')}</Button>}
        />
      ) : visibleIds.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={t('catalog.services.emptyTitle')}
          description={t('catalog.services.emptyDescription', { category: category?.name ?? t('catalog.services.thisCategory') })}
          action={
            <Button icon={<Plus className="size-4" />} onClick={() => navigate(`/catalog/services/new?category=${catId}`)}>
              {t('catalog.services.createService')}
            </Button>
          }
        />
      ) : (
        <div>
          <p className="text-xs text-ink-soft mb-2">{t('catalog.services.dragHint')}</p>
          <ul ref={sortable.containerRef} className="grid gap-2.5">
            {visibleIds.map((id) => {
              const s = byId.get(id)
              if (!s) return null
              return (
                <li key={id} ref={sortable.rowRef(id)} style={sortable.rowStyle(id)}>
                  <ServiceRow {...rowProps(s)} dragging={sortable.draggingId === id} handle={<DragHandle label={t('catalog.services.reorder', { name: s.name })} active={sortable.draggingId === id} {...sortable.handleProps(id)} />} />
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {archived.length > 0 && (
        <div className="grid gap-2.5">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="justify-self-start inline-flex items-center gap-2 rounded-full px-3 min-h-11 text-sm font-semibold text-ink-soft hover:bg-lavender-light hover:text-deep-purple"
          >
            <Archive className="size-4" /> {showArchived ? t('catalog.services.hideArchived', { n: archived.length }) : t('catalog.services.showArchived', { n: archived.length })}
          </button>
          {showArchived && (
            <ul className="grid gap-2.5">
              {archived.map((s) => (
                <li key={s.id}>
                  <ServiceRow {...rowProps(s)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <CategoryManager open={managing} onClose={() => setManaging(false)} categories={categories} services={services} />

      <ConfirmDialog
        open={!!deleting && inUse.length > 0}
        title={t('catalog.svc.inUseTitle')}
        busy={busy}
        confirmLabel={canArchive ? t('catalog.services.archive') : t('common.close')}
        onConfirm={() => {
          if (deleting && canArchive) void run(() => servicesRepo.setStatus(deleting.id, 'archived'), t('catalog.services.archivedToast', { name: deleting.name }))
          setDeleting(undefined)
        }}
        onCancel={() => setDeleting(undefined)}
      >
        <p>
          <b>{deleting?.name}</b> {tp('catalog.svc.inUseBody', inUse.length)} {inUse.slice(0, 5).map((o) => o.code).join(', ')}
          {inUse.length > 5 && '…'}
        </p>
        <p>{t(canArchive ? 'catalog.svc.inUseHint' : 'catalog.svc.inUseArchived')}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={!!deleting && inUse.length === 0}
        danger
        busy={busy}
        title={t('catalog.services.deleteTitle')}
        confirmLabel={t('catalog.services.deleteConfirm')}
        onConfirm={doDelete}
        onCancel={() => setDeleting(undefined)}
      >
        <p>
          <b>{deleting?.name}</b> {t('catalog.services.deleteBody', { n: deleting?.catalogItemIds.length ?? 0 })}
        </p>
        <p>{t('catalog.services.deleteHint')}</p>
      </ConfirmDialog>
    </div>
  )
}

/* ================= Row ================= */

/** Literal classes (Tailwind must see them) that beat the input's default colors. */
const STATUS_SELECT_TONE: Record<ServiceStatus, string> = {
  waitlist: '!bg-sky !text-sky-ink',
  open: '!bg-mint !text-mint-ink',
  closed: '!bg-peach !text-peach-ink',
  draft: '!bg-butter !text-butter-ink',
  archived: '!bg-canvas !text-ink-soft',
}

function ServiceRow({
  service: s,
  queue,
  fallbackFileId,
  categories,
  categoryName,
  handle,
  dragging,
  onStatus,
  onDuplicate,
  onMove,
  onArchive,
  onRestore,
  onDelete,
}: {
  service: Service
  queue?: ServiceQueue
  fallbackFileId?: string
  categories: ServiceCategory[]
  categoryName?: string
  handle?: React.ReactNode
  dragging?: boolean
  onStatus: (s: ServiceStatus) => void
  onDuplicate: () => void
  onMove: (c: ServiceCategory) => void
  onArchive: () => void
  onRestore: () => void
  onDelete: () => void
}) {
  const { t, tp } = useT()
  const isArchived = s.status === 'archived'
  const now = useNow()
  const auto = effectiveStatus(s, queue, now)
  const base = foldTimer(s, now)
  const moveTargets = categories.filter((c) => c.id !== s.categoryId)
  return (
    <article
      className={`card relative cursor-pointer flex flex-wrap xl:flex-nowrap items-center gap-x-3 gap-y-2 p-2 pr-3 min-h-20 transition-shadow ${
        dragging ? 'shadow-xl ring-2 ring-deep-purple' : 'hover:border-soft-purple'
      } ${isArchived ? 'opacity-75' : ''}`}
    >
      <ServiceCover service={s} fallbackFileId={fallbackFileId} className="w-28 sm:w-32" />

      <div className="flex-1 min-w-48">
        <Link to={`/catalog/services/${s.id}`} className="text-base font-semibold leading-snug after:absolute after:inset-0 after:rounded-[inherit] hover:text-deep-purple">
          {s.name}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
          {isArchived && <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_TONE[s.status]}`}>{SERVICE_STATUS_LABEL[s.status]}</span>}
          {categoryName && <span className="rounded-full bg-lavender-light px-2 py-0.5 font-bold text-deep-purple">({categoryName.toUpperCase()})</span>}
          <span className="font-bold text-deep-purple tracking-wider">{s.prefix}</span>
          <span>{ASSET_TYPE_LABEL[s.assetType]}</span>
          <span>· {tp('catalog.page.designs', s.catalogItemIds.length)}</span>
        </div>
        {!isArchived && base.timer && base.status !== 'draft' && <TimerLine timer={base.timer} />}
        <p className="mt-1 text-sm font-semibold text-ink">{fromPrice(s.price) ?? t('catalog.services.freePrice')}</p>
      </div>

      {auto.auto && (
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[auto.status]}`} title={t(auto.reason === 'timer' ? 'catalog.svc.timerNote' : 'catalog.svc.autoNote')}>
          {SERVICE_STATUS_LABEL[auto.status]} · {auto.reason === 'timer' ? 'timer' : 'auto'}
        </span>
      )}
      <QueueBadge queue={queue} />

      {/* `relative` keeps these controls above the link that covers the whole row. */}
      <div className="relative flex items-center gap-1.5 ml-auto cursor-default">
        {isArchived ? (
          <Button variant="secondary" icon={<ArchiveRestore className="size-4" />} onClick={onRestore}>
            {t('catalog.services.restore')}
          </Button>
        ) : (
          <>
            <Select
              className={`!w-auto !h-11 !rounded-full !border-transparent font-semibold ${STATUS_SELECT_TONE[base.status]}`}
              value={base.status}
              aria-label={t('catalog.page.status')}
              onChange={(e) => onStatus(e.target.value as ServiceStatus)}
            >
              {(['open', 'waitlist', 'closed', 'draft'] as const).map((st) => (
                <option key={st} value={st}>
                  {SERVICE_STATUS_LABEL[st]}
                </option>
              ))}
            </Select>
          </>
        )}
        <Menu
          label={t('catalog.services.moreActions', { name: s.name })}
          sections={[
            { items: [{ label: t('catalog.services.duplicate'), icon: <Copy className="size-4" />, onSelect: onDuplicate }] },
            ...(moveTargets.length
              ? [{ title: t('catalog.services.moveToCategory'), items: moveTargets.map((c) => ({ label: c.name, icon: <FolderInput className="size-4" />, onSelect: () => onMove(c) })) }]
              : []),
            {
              items: [
                isArchived
                  ? { label: t('catalog.services.restore'), icon: <ArchiveRestore className="size-4" />, onSelect: onRestore }
                  : { label: t('catalog.services.archive'), icon: <Archive className="size-4" />, onSelect: onArchive },
                { label: t('common.delete'), icon: <Trash2 className="size-4" />, onSelect: onDelete, danger: true },
              ],
            },
          ]}
        />
        {handle}
      </div>
    </article>
  )
}

/** Next automatic changes: "Opens 7 Jan, 18:00 · Closes 9 Jan, 18:00". */
function TimerLine({ timer }: { timer: ServiceTimer }) {
  const { t } = useT()
  return (
    <p className="mt-1 text-xs text-ink-soft">
      {[
        timer.start && t('catalog.svc.timerFrom', { status: SERVICE_STATUS_LABEL[timer.startStatus], when: formatLocalTime(timer.start) }),
        timer.end && t('catalog.svc.timerFrom', { status: SERVICE_STATUS_LABEL[timer.endStatus], when: formatLocalTime(timer.end) }),
      ]
        .filter(Boolean)
        .join(' · ')}
    </p>
  )
}

function QueueBadge({ queue }: { queue?: ServiceQueue }) {
  const { t } = useT()
  if (!queue) return null
  const slotText = queue.slots === undefined ? t('catalog.services.slotsUnlimited') : queue.full ? t('catalog.services.slotsFull', { slots: queue.slots }) : t('catalog.services.slotsFree', { free: queue.free ?? 0, slots: queue.slots })
  return (
    <div className="flex flex-col items-start md:items-end gap-1 text-xs shrink-0 md:w-36">
      <Tag tone={queue.full ? 'rose' : queue.slots === undefined ? 'plain' : 'mint'}>{slotText}</Tag>
      <span className="inline-flex items-center gap-1 text-ink-soft" title={t('catalog.services.queueTitle')}>
        <Users className="size-3.5" />
        {t('catalog.services.queueCounts', { active: queue.active, waiting: queue.waiting })}
      </span>
    </div>
  )
}

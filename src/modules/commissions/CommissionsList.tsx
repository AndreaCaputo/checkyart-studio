import { useMemo, useState, type ReactNode } from 'react'
import { serviceLabel } from '@/lib/serviceName'
import { useT } from '@/i18n'
import { isToCollect, paymentSummary, toCollect } from '@/lib/payments'
import { formatEUR } from '@/lib/pricing'
import { ORDER_PHASE_LABEL, visiblePhase } from '@/lib/progress'
import { daysRemaining, dueLabel } from '@/lib/time'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, ClipboardList, Plus } from 'lucide-react'
import { db } from '@/db/db'
import {
  ACTIVE_STATUSES,
  COMPLETED_STATUSES,
  ORDER_STATUS_LABEL,
  PENDING_STATUSES,
  PLATFORM_LABEL,
  type Order,
  type OrderStatus,
} from '@/db/types'
import { formatDate } from '@/lib/download'
import { Button } from '@/ui/Button'
import { SearchInput } from '@/ui/Field'
import { EmptyState, StatusPill, Tabs, Tag, Thumb } from '@/ui/misc'
import { PageHeader } from '@/ui/PageHeader'
import { PaymentTag } from './PaymentPanel'
import { DEFAULT_DIR, sortRows, type SortDir, type SortKey } from './listSort'

/** One shared grid template for header + rows: reduced set from md, full set from xl. */
const GRID =
  'md:grid-cols-[9.5rem_minmax(0,1fr)_5.5rem_8.5rem] xl:grid-cols-[9.5rem_minmax(0,1.2fr)_minmax(0,1fr)_3.5rem_minmax(0,0.8fr)_5.5rem_9rem]'

const STATUS_FLOW = Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]

type Filter = 'all' | 'pending' | 'active' | 'completed' | 'due' | 'archived'
const FILTER_STATUSES: Record<Exclude<Filter, 'all' | 'due'>, OrderStatus[]> = {
  pending: PENDING_STATUSES,
  active: ACTIVE_STATUSES,
  completed: COMPLETED_STATUSES,
  archived: ['archived'],
}

/** First available image for an order: first catalog design, else first reference. */
export function useOrderThumbs(orders: Order[] | undefined) {
  return useLiveQuery(async () => {
    const map = new Map<string, string | undefined>()
    for (const o of orders ?? []) {
      const cid = o.items.find((i) => i.catalogItemId)?.catalogItemId
      const c = cid ? await db.catalogItems.get(cid) : undefined
      map.set(o.id, c?.imageFileId ?? o.referenceFileIds[0])
    }
    return map
  }, [orders])
}

export function CommissionsList() {
  const { t, tp } = useT()
  const [params] = useSearchParams()
  const [filter, setFilter] = useState<Filter>(params.get('filter') === 'due' ? 'due' : 'all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'updated', dir: 'desc' })
  const orders = useLiveQuery(() => db.orders.orderBy('updatedAt').reverse().toArray(), [])
  const clients = useLiveQuery(async () => new Map((await db.clients.toArray()).map((c) => [c.id, c])), [])
  const thumbs = useOrderThumbs(orders)

  const counts = useMemo(() => {
    const c = { all: 0, pending: 0, active: 0, completed: 0, archived: 0 }
    for (const o of orders ?? []) {
      if (o.status !== 'archived') c.all++
      for (const k of Object.keys(FILTER_STATUSES) as (keyof typeof FILTER_STATUSES)[])
        if (FILTER_STATUSES[k].includes(o.status)) c[k]++
    }
    return c
  }, [orders])

  const due = useMemo(() => toCollect(orders ?? []), [orders])
  const inFilter = (o: Order) =>
    filter === 'all' ? o.status !== 'archived' : filter === 'due' ? isToCollect(o) : FILTER_STATUSES[filter].includes(o.status)

  const filtered = (orders ?? []).filter((o) => {
    if (!inFilter(o)) return false
    if (!q.trim()) return true
    const c = clients?.get(o.clientId)
    const hay = `${o.code} ${c?.name ?? ''} ${c?.code ?? ''} ${o.items.map((i) => i.name).join(' ')}`
    return hay.toLowerCase().includes(q.trim().toLowerCase())
  })
  const sorted = useMemo(
    () =>
      sortRows(
        filtered.map((o) => ({
          o,
          statusRank: STATUS_FLOW.indexOf(o.status),
          clientName: clients?.get(o.clientId)?.name ?? '',
          total: o.totalPrice ?? 0,
          deadline: o.deadline?.date,
          createdAt: o.createdAt,
          updatedAt: o.updatedAt,
        })),
        sort.key,
        sort.dir,
      ).map((r) => r.o),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, clients, filter, q, sort],
  )

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: DEFAULT_DIR[key] }))

  const header = (children: ReactNode, className = '') => (
    <span className={`min-w-0 truncate text-xs font-bold uppercase tracking-[0.12em] text-ink-soft ${className}`}>{children}</span>
  )
  const sortHeader = (k: SortKey, label: string, right?: boolean) => {
    const active = sort.key === k
    const Icon = sort.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <span
        key={k}
        className={`min-w-0 ${right ? 'text-right' : ''}`}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          onClick={() => toggleSort(k)}
          aria-label={t('commissions.list.sortBy', { col: label })}
          className={`inline-flex max-w-full items-center gap-1 text-xs font-bold uppercase tracking-[0.12em] hover:text-ink ${active ? 'text-ink' : 'text-ink-soft'}`}
        >
          <span className="truncate">{label}</span>
          {active && <Icon className="size-3 shrink-0" aria-hidden />}
        </button>
      </span>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow={t('commissions.eyebrow')}
        title={t('commissions.list.title')}
        description={t('commissions.list.description')}
        actions={
          <Link to="/commissions/new">
            <Button icon={<Plus className="size-4" />}>{t('commissions.new')}</Button>
          </Link>
        }
      />
      <div className="flex flex-col items-start max-md:items-stretch xl:flex-row xl:items-center gap-3 justify-between mb-5">
        <Tabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('commissions.list.tabAll'), count: counts.all },
            { value: 'pending', label: t('commissions.list.tabPending'), count: counts.pending },
            { value: 'active', label: t('commissions.list.tabActive'), count: counts.active },
            { value: 'completed', label: t('commissions.list.tabCompleted'), count: counts.completed },
            { value: 'due', label: t('commissions.list.tabDue'), count: due.count },
            { value: 'archived', label: t('commissions.list.tabArchived'), count: counts.archived },
          ]}
        />
        <SearchInput value={q} onChange={setQ} placeholder={t('commissions.list.search')} className="md:w-80" />
      </div>

      {filter === 'due' && due.count > 0 && (
        <p className="mb-3 text-sm text-ink-soft">
          <strong className="text-ink tabular-nums">{formatEUR(due.amount)}</strong> {tp('commissions.list.dueSum', due.count)}
        </p>
      )}

      {orders && orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={t('commissions.list.emptyTitle')}
          description={t('commissions.list.emptyDescription')}
          action={
            <Link to="/commissions/new">
              <Button icon={<Plus className="size-4" />}>{t('commissions.new')}</Button>
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <p className="text-sm text-ink-soft card p-6">{t('commissions.list.noMatch')}</p>
      ) : (
        <div className="card overflow-hidden">
          <div className={`hidden md:grid ${GRID} gap-x-3 xl:gap-x-5 items-center px-4 py-2.5 border-b border-line`}>
            {sortHeader('status', t('commissions.list.col.status'))}
            {sortHeader('client', t('commissions.list.col.client'))}
            {header(t('commissions.list.col.services'), "hidden xl:block")}
            {header(t('commissions.list.col.assets'), "hidden xl:block text-center")}
            {header(t('commissions.list.col.platforms'), "hidden xl:block")}
            {sortHeader('total', t('commissions.list.col.total'), true)}
            {sortHeader('deadline', t('commissions.list.col.deadline'))}
          </div>
          <ul className="divide-y divide-line">
            {sorted.map((o) => {
              const c = clients?.get(o.clientId)
              const clientName = c?.name ?? t('commissions.list.clientRemoved')
              const services = [...new Set(o.items.map((i) => serviceLabel(i.serviceName)))].join(' + ') || '—'
              const platforms = o.platforms.map((p) => PLATFORM_LABEL[p]).join(', ') || '—'
              const open = !['completed', 'delivered', 'archived'].includes(o.status)
              const days = o.deadline ? daysRemaining(o.deadline) : 0
              const rush = !!o.rush && o.rush !== 'standard'
              const dueTag =
                o.deadline && open ? (
                  <Tag tone={days < 0 ? 'rose' : days <= 7 ? 'butter' : 'plain'}>{dueLabel(days).label}</Tag>
                ) : null
              const phase = visiblePhase(o)
              const payTag = isToCollect(o) || paymentSummary(o).state === 'paid' ? <PaymentTag order={o} /> : null
              const rushTag = rush ? <Tag tone="peach">{t('commissions.rush')}</Tag> : null
              return (
                <li key={o.id}>
                  <Link
                    to={o.status === 'draft' ? `/commissions/${o.id}/edit` : `/commissions/${o.id}`}
                    className="block px-4 py-3 hover:bg-lavender-light transition-colors"
                  >
                    {/* Below md: compact two-line row */}
                    <div className="md:hidden flex items-center gap-3">
                      <Thumb fileId={thumbs?.get(o.id)} className="size-9 shrink-0" fit="cover" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{clientName}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <StatusPill status={o.status} />
                          {phase && <span className="text-xs text-ink-soft">{ORDER_PHASE_LABEL[phase]}</span>}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-sm font-semibold tabular-nums">{formatEUR(o.totalPrice)}</span>
                        {o.deadline && <span className="text-xs tabular-nums text-ink-soft">{formatDate(`${o.deadline.date}T12:00:00`)}</span>}
                        {(dueTag || rushTag || payTag) && <span className="flex flex-wrap justify-end gap-1">{dueTag}{rushTag}{payTag}</span>}
                      </div>
                    </div>
                    {/* From md: table row */}
                    <div className={`hidden md:grid ${GRID} gap-x-3 xl:gap-x-5 items-center`}>
                      <div className="flex min-w-0 flex-col items-start gap-1">
                        <StatusPill status={o.status} />
                        {phase && <span className="pl-2.5 text-xs text-ink-soft">{ORDER_PHASE_LABEL[phase]}</span>}
                      </div>
                      <div className="min-w-0 flex items-center gap-2.5">
                        <Thumb fileId={thumbs?.get(o.id)} className="size-9 shrink-0" fit="cover" />
                        <div className="min-w-0">
                          <p className="font-semibold truncate" title={clientName}>{clientName}</p>
                          <p className="text-xs text-ink-soft truncate" title={`${t('commissions.list.col.created')}: ${formatDate(o.createdAt)}`}>{formatDate(o.createdAt)}</p>
                        </div>
                      </div>
                      <p className="hidden xl:block min-w-0 truncate text-sm text-ink-soft" title={services}>{services}</p>
                      <p className="hidden xl:block text-center text-sm tabular-nums">{o.items.length}</p>
                      <p className="hidden xl:block min-w-0 truncate text-sm text-ink-soft" title={platforms}>{platforms}</p>
                      <div className="flex flex-col items-end gap-1">
                        <span className="tabular-nums font-semibold">{formatEUR(o.totalPrice)}</span>
                        {payTag}
                      </div>
                      <div className="min-w-0 text-sm">
                        {o.deadline || rush ? (
                          <div className="flex flex-col items-start gap-1">
                            {o.deadline && <span className="tabular-nums">{formatDate(`${o.deadline.date}T12:00:00`)}</span>}
                            {(dueTag || rushTag) && <span className="flex flex-wrap gap-1">{dueTag}{rushTag}</span>}
                          </div>
                        ) : (
                          <span className="text-ink-soft">—</span>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </>
  )
}

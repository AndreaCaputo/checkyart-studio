import { useMemo, useState } from 'react'
import { serviceLabel } from '@/lib/serviceName'
import { useT } from '@/i18n'
import { formatEUR } from '@/lib/pricing'
import { daysRemaining, dueLabel } from '@/lib/time'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ClipboardList, Plus } from 'lucide-react'
import { db } from '@/db/db'
import {
  ACTIVE_STATUSES,
  COMPLETED_STATUSES,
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

type Filter = 'all' | 'pending' | 'active' | 'completed' | 'archived'
const FILTER_STATUSES: Record<Exclude<Filter, 'all'>, OrderStatus[]> = {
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
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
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

  const shown = (orders ?? []).filter((o) => {
    if (filter === 'all' ? o.status === 'archived' : !FILTER_STATUSES[filter].includes(o.status)) return false
    if (!q.trim()) return true
    const c = clients?.get(o.clientId)
    const hay = `${o.code} ${c?.name ?? ''} ${c?.code ?? ''} ${o.items.map((i) => i.name).join(' ')}`
    return hay.toLowerCase().includes(q.trim().toLowerCase())
  })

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
      <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between mb-5">
        <Tabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('commissions.list.tabAll'), count: counts.all },
            { value: 'pending', label: t('commissions.list.tabPending'), count: counts.pending },
            { value: 'active', label: t('commissions.list.tabActive'), count: counts.active },
            { value: 'completed', label: t('commissions.list.tabCompleted'), count: counts.completed },
            { value: 'archived', label: t('commissions.list.tabArchived'), count: counts.archived },
          ]}
        />
        <SearchInput value={q} onChange={setQ} placeholder={t('commissions.list.search')} className="md:w-80" />
      </div>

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
      ) : shown.length === 0 ? (
        <p className="text-sm text-ink-soft card p-6">{t('commissions.list.noMatch')}</p>
      ) : (
        <ul className="grid gap-2.5">
          {shown.map((o) => {
            const c = clients?.get(o.clientId)
            return (
              <li key={o.id}>
                <Link
                  to={o.status === 'draft' ? `/commissions/${o.id}/edit` : `/commissions/${o.id}`}
                  className="card flex items-center gap-4 p-3 pr-4 hover:border-soft-purple transition-colors"
                >
                  <Thumb fileId={thumbs?.get(o.id)} className="size-14" fit="cover" />
                  <div className="min-w-0 flex-1 grid sm:grid-cols-[1.3fr_1fr_auto] gap-x-4 gap-y-1 items-center">
                    <div className="min-w-0">
                      <p className="font-semibold">{c?.name ?? t('commissions.list.clientRemoved')}</p>
                      <p className="text-xs text-ink-soft">
                        <span className="font-mono text-deep-purple">{o.code}</span> · {formatDate(o.createdAt)}
                      </p>
                    </div>
                    <div className="text-sm text-ink-soft">
                      <p>
                        {[...new Set(o.items.map((i) => serviceLabel(i.serviceName)))].join(' + ') || '—'}
                      </p>
                      <p className="text-xs">
                        {tp('commissions.assetCount', o.items.length)} · {formatEUR(o.totalPrice)}
                        {o.platforms.length > 0 && ` · ${o.platforms.map((p) => PLATFORM_LABEL[p]).join(', ')}`}
                      </p>
                      {(o.deadline || o.rush !== 'standard') && (
                        <p className="mt-1 flex flex-wrap gap-1">
                          {o.deadline && !['completed', 'delivered', 'archived'].includes(o.status) && <Tag tone={daysRemaining(o.deadline) < 0 ? 'rose' : daysRemaining(o.deadline) <= 7 ? 'butter' : 'plain'}>{dueLabel(daysRemaining(o.deadline)).label}</Tag>}
                          {o.rush && o.rush !== 'standard' && <Tag tone="peach">{t('commissions.rush')}</Tag>}
                        </p>
                      )}
                    </div>
                    <StatusPill status={o.status} />
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

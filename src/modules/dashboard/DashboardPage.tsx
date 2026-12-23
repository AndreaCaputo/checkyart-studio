import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Plus, X, Zap } from 'lucide-react'
import { db } from '@/db/db'
import { t, tp, useT } from '@/i18n'
import { defaultArtistProfile, getArtistProfile } from '@/db/settings'
import { RUSH_LABEL, type Client, type Order } from '@/db/types'
import { dateIn, formatDateLong } from '@/lib/time'
import { queueByService } from '@/lib/queue'
import { deadlinesByDay, prioritizeOrders, priorityCounts, type PrioritizedOrder, type PriorityTier } from '@/lib/priority'
import { ORDER_PHASE_LABEL, revisionSummary, visiblePhase } from '@/lib/progress'
import { StatusPill, Tag } from '@/ui/misc'
import { BackupNotice } from './BackupNotice'
import { orderServices } from './stats'
import { UpdateNotice } from '@/app/UpdateNotice'

const LIST_SIZE = 8
const CALENDAR_DAYS = 7

/** Current time, refreshed every 20s ("today" for deadlines). */
function useNow(intervalMs = 20_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

/* ---------------- Header: title + one line of counters ---------------- */

function Counter({ n, label, dot }: { n: number; label: string; dot?: string }) {
  const on = n > 0
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${on && dot ? 'text-ink font-semibold' : 'text-ink-soft'}`}>
      {dot && <span className={`size-2 rounded-full ${on ? dot : 'bg-line'}`} aria-hidden />}
      <span className="tabular-nums">{n}</span> {label}
    </span>
  )
}

function CountersLine({ orders, now }: { orders: Order[]; now: Date }) {
  const { t } = useT()
  const c = priorityCounts(orders, now)
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" aria-label={t('dashboard.counters.aria')}>
      <Counter n={c.overdue} label={t('dashboard.counters.overdue')} dot="bg-rose-ink" />
      <Counter n={c.today} label={t('dashboard.counters.today')} dot="bg-butter-ink" />
      <Counter n={c.rush} label={t('dashboard.counters.rush')} dot="bg-peach-ink" />
      <Counter n={c.inProgress} label={t('dashboard.counters.inProgress')} />
      <Counter n={c.pending} label={t('dashboard.counters.pending')} />
    </p>
  )
}

/* ---------------- Main: what to do, by priority ---------------- */

const TIER: Record<PriorityTier, { bar: string }> = {
  overdue: { bar: 'bg-rose-ink' },
  rush: { bar: 'bg-peach-ink' },
  soon: { bar: 'bg-butter-ink' },
  later: { bar: 'bg-soft-purple' },
  none: { bar: 'bg-line' },
}

function dueText(days: number | undefined) {
  if (days === undefined) return { big: '—', small: t('dashboard.due.none') }
  if (days < 0) return { big: String(-days), small: tp('dashboard.due.ago', -days) }
  if (days === 0) return { big: t('dashboard.due.today'), small: '' }
  return { big: String(days), small: tp('dashboard.due.days', days) }
}

function PriorityRow({ p, client }: { p: PrioritizedOrder; client?: Client }) {
  const { t, tp, locale } = useT()
  const o = p.order
  const phase = visiblePhase(o)
  const extra = revisionSummary(o).extra
  const due = dueText(p.days)
  const services = orderServices(o)
  return (
    <li>
      <Link
        to={`/commissions/${o.id}`}
        className="relative flex items-center gap-4 pl-5 pr-4 py-3 hover:bg-lavender-light/50 active:bg-lavender-light transition-colors"
      >
        <span className={`absolute left-0 inset-y-0 w-1.5 ${TIER[p.tier].bar}`} aria-hidden />
        <div className="w-14 shrink-0 text-center">
          <p
            className={`font-display font-semibold tabular-nums leading-none ${due.big.length > 3 ? 'text-lg' : 'text-2xl'} ${
              p.tier === 'overdue' ? 'text-rose-ink' : p.days === 0 ? 'text-peach-ink' : ''
            }`}
          >
            {due.big}
          </p>
          {due.small && <p className="text-[11px] text-ink-soft mt-0.5">{due.small}</p>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold truncate">{client?.name ?? t('dashboard.row.unknownClient')}</p>
          <p className="text-xs text-ink-soft truncate">
            <span className="font-mono text-deep-purple">{o.code}</span>
            {services.length > 0 && <> · {services.join(', ')}</>}
            {o.deadline && <> · {formatDateLong(o.deadline.date, locale)}</>}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {p.tier === 'overdue' && <span className="text-xs font-bold text-rose-ink">{t('dashboard.row.overdue')}</span>}
          {o.rush !== 'standard' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-peach text-peach-ink px-2.5 py-0.5 text-xs font-bold">
              <Zap className="size-3" aria-hidden /> {RUSH_LABEL[o.rush]}
            </span>
          )}
          <span className="flex flex-wrap items-center justify-end gap-1.5">
            {phase && <Tag tone="plain">{ORDER_PHASE_LABEL[phase]}</Tag>}
            <StatusPill status={o.status} />
          </span>
          {extra > 0 && <span className="text-xs font-semibold text-rose-ink">{tp('commissions.progress.extra', extra)}</span>}
        </div>
      </Link>
    </li>
  )
}

function PriorityList({
  list,
  clients,
  dayFilter,
  onClearDay,
}: {
  list: PrioritizedOrder[]
  clients: Map<string, Client> | undefined
  dayFilter?: { index: number; label: string }
  onClearDay: () => void
}) {
  const { t } = useT()
  const shown = dayFilter ? list.filter((p) => p.days === dayFilter.index) : list.slice(0, LIST_SIZE)
  return (
    <section aria-label={t('dashboard.todo.title')} className="min-w-0">
      <div className="flex items-end justify-between gap-3 mb-3">
        <h2 className="text-xl font-semibold">{t('dashboard.todo.title')}</h2>
        {dayFilter ? (
          <button type="button" onClick={onClearDay} className="inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-deep-purple">
            {t('dashboard.todo.dayDeadlines', { label: dayFilter.label })} <X className="size-4" aria-label={t('dashboard.todo.showAll')} />
          </button>
        ) : (
          list.length > 0 && (
            <Link to="/commissions" className="inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-deep-purple">
              {t('dashboard.todo.allCommissions')} <ArrowRight className="size-4" />
            </Link>
          )
        )}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-ink-soft py-2">
          {dayFilter ? t('dashboard.todo.emptyDay') : t('dashboard.todo.emptyAll')}{' '}
          {!dayFilter && (
            <Link to="/commissions/new" className="font-semibold text-deep-purple underline">
              {t('dashboard.todo.newCommission')}
            </Link>
          )}
        </p>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {shown.map((p) => (
            <PriorityRow key={p.order.id} p={p} client={clients?.get(p.order.clientId)} />
          ))}
        </ul>
      )}
      {!dayFilter && list.length > LIST_SIZE && (
        <p className="mt-2 text-xs text-ink-soft">
          {t('dashboard.todo.moreBefore', { n: list.length - LIST_SIZE })}{' '}
          <Link to="/commissions" className="font-semibold text-deep-purple underline">
            {t('dashboard.todo.moreLink')}
          </Link>
          .
        </p>
      )}
    </section>
  )
}

/* ---------------- Right column: next 7 days + queue ---------------- */

function addDays(isoDate: string, n: number) {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n))
}

function WeekStrip({
  orders,
  today,
  now,
  selected,
  onSelect,
}: {
  orders: Order[]
  today: string
  now: Date
  selected?: number
  onSelect: (i: number | undefined, label: string) => void
}) {
  const { t, locale } = useT()
  const counts = deadlinesByDay(orders, CALENDAR_DAYS, now)
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' }).format(d)
  return (
    <section className="card p-4" aria-label={t('dashboard.week.title')}>
      <h2 className="text-sm font-semibold mb-3">{t('dashboard.week.title')}</h2>
      <ol className="grid grid-cols-7 gap-1">
        {counts.map((c, i) => {
          const d = addDays(today, i)
          const label = i === 0 ? t('dashboard.week.today') : fmt(d, { weekday: 'short', day: 'numeric' })
          const isSel = selected === i
          return (
            <li key={i}>
              <button
                type="button"
                disabled={c.count === 0}
                onClick={() => onSelect(isSel ? undefined : i, label)}
                aria-pressed={isSel}
                aria-label={`${tp('dashboard.week.day', c.count, { date: fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }) })}${c.rush ? t('dashboard.week.dayRush', { n: c.rush }) : ''}`}
                className={`w-full rounded-xl py-2 flex flex-col items-center gap-1 transition-colors ${
                  isSel ? 'bg-deep-purple text-on-accent' : i === 0 ? 'bg-lavender-light' : ''
                } ${c.count ? 'hover:bg-lavender cursor-pointer' : 'cursor-default'}`}
              >
                <span className={`text-[10px] font-semibold uppercase ${isSel ? 'text-on-accent/80' : 'text-ink-soft'}`}>
                  {fmt(d, { weekday: 'narrow' })}
                </span>
                <span className="text-sm font-semibold tabular-nums">{fmt(d, { day: 'numeric' })}</span>
                <span className="flex gap-0.5 h-1.5" aria-hidden>
                  {c.rush > 0 && <span className="size-1.5 rounded-full bg-peach-ink" />}
                  {c.count - c.rush > 0 && <span className={`size-1.5 rounded-full ${isSel ? 'bg-surface' : 'bg-deep-purple'}`} />}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      <p className="mt-2 flex gap-3 text-[11px] text-ink-soft">
        <span className="inline-flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-deep-purple" /> {t('dashboard.week.legendDeadline')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-peach-ink" /> {t('dashboard.counters.rush')}
        </span>
      </p>
    </section>
  )
}

function QueueCard({ orders }: { orders: Order[] }) {
  const { t } = useT()
  const services = useLiveQuery(() => db.services.where('status').anyOf('open', 'waitlist').sortBy('sortOrder'), [])
  const queue = useMemo(() => (services ? queueByService(services, orders) : undefined), [services, orders])
  if (!services || services.length === 0 || !queue) return null
  return (
    <section className="card p-4" aria-label={t('dashboard.queue.title')}>
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="text-sm font-semibold">{t('dashboard.queue.title')}</h2>
        <Link to="/catalog/services" className="text-xs font-semibold text-deep-purple min-h-8 inline-flex items-center">
          {t('dashboard.queue.services')}
        </Link>
      </div>
      <ul className="grid gap-2.5">
        {services.map((s) => {
          const q = queue.get(s.id)!
          return (
            <li key={s.id} className="text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate">{s.name}</span>
                <span className="text-xs tabular-nums whitespace-nowrap text-ink-soft">
                  {q.slots !== undefined ? (
                    q.full ? (
                      <strong className="text-rose-ink">{t('dashboard.queue.full')}</strong>
                    ) : (
                      `${q.active}/${q.slots}`
                    )
                  ) : (
                    t('dashboard.queue.active', { n: q.active })
                  )}
                  {q.waiting > 0 && ` · ${t('dashboard.queue.waiting', { n: q.waiting })}`}
                </span>
              </div>
              {q.slots !== undefined && q.slots > 0 && (
                <div className="mt-1 flex gap-0.5" aria-hidden>
                  {Array.from({ length: Math.min(q.slots, 12) }, (_, i) => (
                    <span key={i} className={`h-1 flex-1 rounded-full ${i < q.active ? 'bg-deep-purple' : 'bg-lavender-light'}`} />
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ---------------- Page ---------------- */

export function DashboardPage() {
  const { t } = useT()
  const now = useNow()
  const profile = useLiveQuery(() => getArtistProfile(), []) ?? defaultArtistProfile()
  const orders = useLiveQuery(() => db.orders.toArray(), [])
  const clientList = useLiveQuery(() => db.clients.toArray(), [])
  const clients = useMemo(() => clientList && new Map(clientList.map((c) => [c.id, c])), [clientList])
  const list = useMemo(() => prioritizeOrders(orders ?? [], now), [orders, now])
  const [day, setDay] = useState<{ index: number; label: string }>()
  const today = dateIn(profile.timezone, now)

  return (
    <>
      <UpdateNotice />
      <BackupNotice now={now} />
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">{t('dashboard.title')}</h1>
          {orders && <CountersLine orders={orders} now={now} />}
        </div>
        <Link
          to="/commissions/new"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-deep-purple text-on-accent hover:bg-deep-purple-dark shadow-sm h-12 px-6 text-sm font-bold tracking-wide uppercase transition-colors shrink-0"
        >
          <Plus className="size-5" /> {t('dashboard.newCommission')}
        </Link>
      </header>

      {orders && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem] gap-6 items-start">
          <PriorityList list={list} clients={clients} dayFilter={day} onClearDay={() => setDay(undefined)} />
          <aside className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <WeekStrip
              orders={orders}
              today={today}
              now={now}
              selected={day?.index}
              onSelect={(i, label) => setDay(i === undefined ? undefined : { index: i, label })}
            />
            <QueueCard orders={orders} />
          </aside>
        </div>
      )}
    </>
  )
}

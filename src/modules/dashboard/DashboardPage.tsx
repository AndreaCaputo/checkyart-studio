import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ArrowRight, CalendarCheck, CalendarClock, ClipboardList, Clock, Layers, Plus, Zap } from 'lucide-react'
import { db } from '@/db/db'
import { defaultArtistProfile, getArtistProfile } from '@/db/settings'
import { RUSH_LABEL, type Client, type Order } from '@/db/types'
import { formatEUR } from '@/lib/pricing'
import { dateIn, daysRemaining, dueLabel, formatClock, formatDateLong, tzOffsetLabel, type DueTone } from '@/lib/time'
import { queueByService } from '@/lib/queue'
import { EmptyState, StatusPill, Tag } from '@/ui/misc'
import { BusinessOverview } from './BusinessOverview'
import { deadlinePriority, orderServices, orderValue, upcomingDeadlines, type Priority } from './stats'

/** Current time, refreshed every 20s (clock + "today" for deadlines and periods). */
function useNow(intervalMs = 20_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

function hourIn(tz: string, now: Date) {
  try {
    return Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(now))
  } catch {
    return now.getHours()
  }
}

function longDateIn(tz: string, now: Date) {
  try {
    return new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz }).format(now)
  } catch {
    return now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  }
}

const DUE_TONE: Record<DueTone, 'rose' | 'peach' | 'butter' | 'plain'> = { overdue: 'rose', soon: 'peach', near: 'butter', ok: 'plain' }

function DueBadge({ order }: { order: Order }) {
  if (!order.deadline || !['pending', 'in_progress', 'ready_for_review'].includes(order.status)) return null
  const d = dueLabel(daysRemaining(order.deadline))
  return <Tag tone={DUE_TONE[d.tone]}>{d.label}</Tag>
}

function RushBadge({ order }: { order: Order }) {
  if (order.rush === 'standard') return null
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-peach text-peach-ink px-2.5 py-0.5 text-xs font-bold">
      <Zap className="size-3" aria-hidden /> Rush · {RUSH_LABEL[order.rush]}
    </span>
  )
}

function SectionTitle({ title, hint, to }: { title: string; hint?: string; to?: string }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-3">
      <div>
        <h2 className="text-2xl font-semibold">{title}</h2>
        {hint && <p className="text-sm text-ink-soft">{hint}</p>}
      </div>
      {to && (
        <Link to={to} className="text-sm font-semibold text-deep-purple inline-flex items-center gap-1 min-h-11">
          Tutte <ArrowRight className="size-4" />
        </Link>
      )}
    </div>
  )
}

function RecentOrders({ orders, clients }: { orders: Order[] | undefined; clients: Map<string, Client> | undefined }) {
  if (orders && orders.length === 0)
    return (
      <EmptyState
        icon={ClipboardList}
        title="Ancora nessun ordine"
        description="Le commissioni che registri compariranno qui."
        action={
          <Link to="/commissions/new" className="text-sm font-semibold text-deep-purple underline">
            Crea la prima commissione
          </Link>
        }
      />
    )
  return (
    <ul className="card divide-y divide-line overflow-hidden">
      {(orders ?? []).map((o) => {
        const services = orderServices(o)
        return (
          <li key={o.id}>
            <Link
              to={`/commissions/${o.id}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 px-4 py-3.5 hover:bg-lavender-light/50 active:bg-lavender-light transition-colors"
            >
              <div className="min-w-0">
                <p className="font-semibold">{clients?.get(o.clientId)?.name ?? 'Cliente sconosciuto'}</p>
                <p className="text-xs text-ink-soft mt-0.5">
                  <span className="font-mono text-deep-purple">{o.code}</span>
                  {services.length > 0 && <> · {services.join(', ')}</>}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold tabular-nums">{formatEUR(orderValue(o))}</p>
                <p className="text-xs text-ink-soft">
                  {o.items.length} asset
                </p>
              </div>
              <div className="col-span-2 flex flex-wrap items-center gap-1.5">
                <StatusPill status={o.status} />
                <DueBadge order={o} />
                <RushBadge order={o} />
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

const PRIORITY: Record<Priority, { label: string; bar: string; tone: 'rose' | 'peach' | 'butter' | 'plain' }> = {
  overdue: { label: 'Overdue', bar: 'bg-rose-ink', tone: 'rose' },
  rush: { label: 'Rush', bar: 'bg-peach-ink', tone: 'peach' },
  soon: { label: 'Vicina', bar: 'bg-butter-ink', tone: 'butter' },
  normal: { label: 'Regolare', bar: 'bg-line', tone: 'plain' },
}

function UpcomingDeadlines({ orders, clients, now }: { orders: Order[] | undefined; clients: Map<string, Client> | undefined; now: Date }) {
  const list = useMemo(() => upcomingDeadlines(orders ?? []), [orders])
  const [showAll, setShowAll] = useState(false)
  if (orders === undefined) return null
  if (list.length === 0)
    return (
      <div className="card px-6 py-8 flex items-center gap-4 bg-gradient-to-br from-mint/40 to-white">
        <span className="grid place-items-center size-12 rounded-2xl bg-mint text-mint-ink shrink-0">
          <CalendarCheck className="size-6" />
        </span>
        <div>
          <p className="font-semibold">Nessuna scadenza in arrivo</p>
          <p className="text-sm text-ink-soft">Le commissioni aperte con una deadline compariranno qui, dalla più urgente.</p>
        </div>
      </div>
    )
  const shown = showAll ? list : list.slice(0, 6)
  return (
    <div className="card overflow-hidden">
      <ul className="divide-y divide-line">
        {shown.map((o) => {
          const days = daysRemaining(o.deadline!, now)
          const p = deadlinePriority(days, o.rush)
          const due = dueLabel(days)
          return (
            <li key={o.id}>
              <Link
                to={`/commissions/${o.id}`}
                className="relative flex items-center gap-4 pl-5 pr-4 py-3 hover:bg-lavender-light/50 active:bg-lavender-light transition-colors"
              >
                <span className={`absolute left-0 inset-y-0 w-1.5 ${PRIORITY[p].bar}`} aria-hidden />
                <div className="w-14 shrink-0 text-center">
                  <p className={`font-display text-2xl font-semibold tabular-nums leading-none ${days < 0 ? 'text-rose-ink' : ''}`}>
                    {Math.abs(days)}
                  </p>
                  <p className="text-[11px] text-ink-soft mt-0.5">{days < 0 ? 'gg fa' : days === 1 ? 'giorno' : 'giorni'}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold truncate">{clients?.get(o.clientId)?.name ?? 'Cliente sconosciuto'}</p>
                  <p className="text-xs text-ink-soft">
                    <span className="font-mono text-deep-purple">{o.code}</span> · {formatDateLong(o.deadline!.date)} · {due.label}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  {p === 'overdue' ? (
                    <Tag tone="rose">
                      <AlertTriangle className="size-3 mr-1" aria-hidden /> Overdue
                    </Tag>
                  ) : p === 'soon' ? (
                    <Tag tone="butter">
                      <Clock className="size-3 mr-1" aria-hidden /> Vicina
                    </Tag>
                  ) : null}
                  <RushBadge order={o} />
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
      {list.length > 6 && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="w-full min-h-11 text-sm font-semibold text-deep-purple border-t border-line hover:bg-lavender-light/50"
        >
          {showAll ? 'Mostra meno' : `Mostra tutte (${list.length})`}
        </button>
      )}
    </div>
  )
}

function QueueCard({ orders }: { orders: Order[] | undefined }) {
  const services = useLiveQuery(() => db.services.where('status').equals('open').sortBy('sortOrder'), [])
  const queue = useMemo(() => (services && orders ? queueByService(services, orders) : undefined), [services, orders])
  if (!services || services.length === 0 || !queue) return null
  return (
    <section className="card p-5">
      <div className="flex items-center gap-2 mb-1">
        <Layers className="size-4 text-deep-purple" />
        <h2 className="text-lg font-semibold">Queue</h2>
      </div>
      <p className="text-xs text-ink-soft mb-3">Servizi aperti: commissioni attive, in attesa e slot liberi.</p>
      <ul className="grid gap-3">
        {services.map((s) => {
          const q = queue.get(s.id)!
          return (
            <li key={s.id}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold truncate">{s.name}</span>
                <span className="text-xs text-ink-soft whitespace-nowrap">
                  {q.slots !== undefined ? (q.full ? <strong className="text-rose-ink">Full</strong> : `${q.free} liberi`) : 'Slot illimitati'}
                </span>
              </div>
              {q.slots !== undefined && q.slots > 0 && (
                <div className="mt-1.5 flex gap-0.5" aria-hidden>
                  {Array.from({ length: Math.min(q.slots, 12) }, (_, i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full ${i < q.active ? 'bg-deep-purple' : 'bg-lavender-light'}`} />
                  ))}
                </div>
              )}
              <p className="text-xs text-ink-soft mt-1">
                {q.active} attive · {q.waiting} in attesa
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function DashboardPage() {
  const now = useNow()
  const profile = useLiveQuery(() => getArtistProfile(), []) ?? defaultArtistProfile()
  const tz = profile.timezone
  const orders = useLiveQuery(() => db.orders.toArray(), [])
  const clientList = useLiveQuery(() => db.clients.toArray(), [])
  const services = useLiveQuery(() => db.services.toArray(), [])
  const clients = useMemo(() => clientList && new Map(clientList.map((c) => [c.id, c])), [clientList])
  const recent = useMemo(
    () =>
      orders
        ?.filter((o) => o.status !== 'archived')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 6),
    [orders],
  )
  const h = hourIn(tz, now)
  const greeting = h < 12 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera'
  const today = dateIn(tz, now)

  return (
    <>
      <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-deep-purple/80 mb-2 flex flex-wrap items-center gap-x-2">
            <span>{longDateIn(tz, now)}</span>
            <span aria-hidden>·</span>
            <time className="tabular-nums" aria-label="Ora locale">
              {formatClock(tz, now)}
            </time>
            <span className="normal-case tracking-normal font-semibold text-ink-soft">
              {tz.replace(/_/g, ' ')} ({tzOffsetLabel(tz, now)})
            </span>
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
            {greeting}, {profile.name || 'artista'} ✦
          </h1>
        </div>
        <Link
          to="/commissions/new"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-deep-purple text-white hover:bg-deep-purple-dark shadow-sm h-14 px-7 text-base font-bold tracking-wide uppercase transition-colors shrink-0"
        >
          <Plus className="size-5" /> New Commission
        </Link>
      </header>

      <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-6 items-start">
        <div className="grid gap-8 min-w-0">
          <section aria-label="Recent Orders">
            <SectionTitle title="Recent Orders" to="/commissions" />
            <RecentOrders orders={recent} clients={clients} />
          </section>
          <section aria-label="Upcoming Deadlines">
            <SectionTitle title="Upcoming Deadlines" hint="Commissioni aperte, dalla più urgente." />
            <UpcomingDeadlines orders={orders} clients={clients} now={now} />
          </section>
        </div>
        <aside className="grid gap-4 lg:sticky lg:top-6">
          <QueueCard orders={orders} />
          <div className="card p-5 bg-gradient-to-br from-lavender-light to-white">
            <div className="flex items-center gap-2 mb-1">
              <CalendarClock className="size-4 text-deep-purple" />
              <h2 className="text-lg font-semibold">Oggi</h2>
            </div>
            <TodaySummary orders={orders} now={now} />
          </div>
        </aside>
      </div>

      {orders && clientList && services && (
        <BusinessOverview orders={orders} clients={clientList} services={services} tz={tz} today={today} />
      )}
    </>
  )
}

/** Small live counters for the day (all link to the commissions list). */
function TodaySummary({ orders, now }: { orders: Order[] | undefined; now: Date }) {
  const open = upcomingDeadlines(orders ?? [])
  const overdue = open.filter((o) => daysRemaining(o.deadline!, now) < 0).length
  const dueToday = open.filter((o) => daysRemaining(o.deadline!, now) === 0).length
  const active = (orders ?? []).filter((o) => o.status === 'in_progress' || o.status === 'ready_for_review').length
  const pending = (orders ?? []).filter((o) => o.status === 'pending').length
  const rows: [string, number, string][] = [
    ['In lavorazione', active, 'text-deep-purple'],
    ['In attesa', pending, 'text-butter-ink'],
    ['Scadono oggi', dueToday, 'text-peach-ink'],
    ['In ritardo', overdue, 'text-rose-ink'],
  ]
  return (
    <Link to="/commissions" className="grid grid-cols-2 gap-2 mt-3">
      {rows.map(([label, n, tone]) => (
        <span key={label} className="rounded-2xl bg-white/80 border border-line px-3 py-2.5 hover:border-soft-purple transition-colors">
          <span className={`block font-display text-2xl font-semibold tabular-nums ${n ? tone : 'text-ink-soft'}`}>{n}</span>
          <span className="block text-xs text-ink-soft">{label}</span>
        </span>
      ))}
    </Link>
  )
}

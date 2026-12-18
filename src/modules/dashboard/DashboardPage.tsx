import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, CheckCircle2, ClipboardList, Clock, ImagePlus, Images, LayoutGrid, Plus, Scissors, UserPlus, Users } from 'lucide-react'
import type { ComponentType } from 'react'
import { db } from '@/db/db'
import { ACTIVE_STATUSES, CATEGORY_LABEL, COMPLETED_STATUSES, PENDING_STATUSES } from '@/db/types'
import { formatDate } from '@/lib/download'
import { EmptyState, StatusPill, Thumb } from '@/ui/misc'
import { PageHeader } from '@/ui/PageHeader'
import { useOrderThumbs } from '@/modules/commissions/CommissionsList'

function useDashboardStats() {
  return useLiveQuery(async () => {
    const [active, pending, completed, clients, assets] = await Promise.all([
      db.orders.where('status').anyOf(ACTIVE_STATUSES).count(),
      db.orders.where('status').anyOf(PENDING_STATUSES).count(),
      db.orders.where('status').anyOf(COMPLETED_STATUSES).count(),
      db.clients.filter((c) => !c.archived).count(),
      db.catalogItems.where('status').equals('active').count(),
    ])
    return { active, pending, completed, clients, assets }
  })
}

function Stat({ label, value, icon: Icon, tone, to }: { label: string; value: number | undefined; icon: ComponentType<{ className?: string }>; tone: string; to: string }) {
  return (
    <Link to={to} className="card p-5 flex flex-col gap-4 hover:border-soft-purple transition-colors">
      <span className={`grid place-items-center size-10 rounded-2xl ${tone}`}>
        <Icon className="size-5" />
      </span>
      <div>
        <p className="font-display text-4xl font-semibold tabular-nums">{value ?? '–'}</p>
        <p className="text-sm text-ink-soft font-medium mt-1">{label}</p>
      </div>
    </Link>
  )
}

const QUICK: { to: string; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { to: '/commissions/new', label: 'New Commission', icon: Plus },
  { to: '/clients?new=1', label: 'New Client', icon: UserPlus },
  { to: '/catalog?new=1&category=ych', label: 'Add Catalog Asset', icon: ImagePlus },
  { to: '/toolbox/template', label: 'Create Template', icon: LayoutGrid },
  { to: '/toolbox/slicer', label: 'Open Auto-Slicer', icon: Scissors },
]

export function DashboardPage() {
  const s = useDashboardStats()
  const recent = useLiveQuery(() => db.orders.orderBy('updatedAt').reverse().filter((o) => o.status !== 'archived').limit(6).toArray())
  const clients = useLiveQuery(async () => new Map((await db.clients.toArray()).map((c) => [c.id, c])))
  const thumbs = useOrderThumbs(recent)
  const greeting = (() => {
    const h = new Date().getHours()
    return h < 12 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera'
  })()

  return (
    <>
      <PageHeader
        eyebrow={new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}
        title={`${greeting}, Checkyart ✦`}
        description="Il punto della situazione sul tuo lavoro, dai dati salvati su questo dispositivo."
      />
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4" aria-label="Riepilogo">
        <Stat to="/commissions" label="Active Commissions" value={s?.active} icon={ClipboardList} tone="bg-lavender text-deep-purple" />
        <Stat to="/commissions" label="Pending Commissions" value={s?.pending} icon={Clock} tone="bg-butter text-butter-ink" />
        <Stat to="/commissions" label="Completed Commissions" value={s?.completed} icon={CheckCircle2} tone="bg-mint text-mint-ink" />
        <Stat to="/clients" label="Total Clients" value={s?.clients} icon={Users} tone="bg-sky text-sky-ink" />
        <Stat to="/catalog" label="Catalog Assets" value={s?.assets} icon={Images} tone="bg-peach text-peach-ink" />
      </section>

      <div className="mt-8 grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-5 items-start">
        <section>
          <div className="flex items-end justify-between mb-3">
            <h2 className="text-2xl font-semibold">Recent Orders</h2>
            <Link to="/commissions" className="text-sm font-semibold text-deep-purple flex items-center gap-1">
              Tutte <ArrowRight className="size-4" />
            </Link>
          </div>
          {recent && recent.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Ancora nessun ordine" description="Le commissioni che registri compariranno qui." />
          ) : (
            <ul className="grid gap-2.5">
              {(recent ?? []).map((o) => (
                <li key={o.id}>
                  <Link to={o.status === 'draft' ? `/commissions/${o.id}/edit` : `/commissions/${o.id}`} className="card flex items-center gap-4 p-3 pr-4 hover:border-soft-purple transition-colors">
                    <Thumb fileId={thumbs?.get(o.id)} className="size-14" fit="cover" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">{clients?.get(o.clientId)?.displayName ?? '—'}</p>
                      <p className="text-xs text-ink-soft truncate">
                        <span className="font-mono text-deep-purple">{o.code}</span> · {CATEGORY_LABEL[o.category]} · {formatDate(o.createdAt)}
                      </p>
                    </div>
                    <StatusPill status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 bg-gradient-to-br from-lavender-light to-white">
          <h2 className="text-xl font-semibold mb-4">Quick Actions</h2>
          <ul className="grid gap-2">
            {QUICK.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <Link to={to} className="flex items-center gap-3 rounded-2xl bg-white/80 border border-line px-4 h-12 font-semibold text-sm hover:border-deep-purple hover:text-deep-purple transition-colors">
                  <Icon className="size-4 text-deep-purple" />
                  {label}
                  <ArrowRight className="size-4 ml-auto opacity-50" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}

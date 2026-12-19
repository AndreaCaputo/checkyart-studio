import { useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { CheckCircle2, Crown, Euro, Percent, Repeat, Users } from 'lucide-react'
import type { Client, Order, Service } from '@/db/types'
import { formatEUR } from '@/lib/pricing'
import { formatDateLong } from '@/lib/time'
import { ColumnChart, SegmentBar, SERIES, TableView } from './charts'
import {
  clientInsights,
  PERIOD_LABEL,
  performance,
  resolvePeriod,
  revenueSeries,
  revenueStats,
  serviceRanking,
  type Granularity,
  type PeriodKind,
  type ServiceMetric,
} from './stats'

const PERIODS: PeriodKind[] = ['this_month', 'last_month', 'this_year', 'all', 'custom']

function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-full bg-lavender-light p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-4 h-11 text-sm font-semibold transition-colors ${
            value === o.value ? 'bg-white text-deep-purple shadow-sm' : 'text-ink-soft hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: ReactNode
  sub?: ReactNode
  tone: string
}) {
  return (
    <div className="card p-4 flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2">
        <span className={`grid place-items-center size-8 rounded-xl ${tone}`}>
          <Icon className="size-4" />
        </span>
        <span className="text-xs font-semibold text-ink-soft uppercase tracking-wide">{label}</span>
      </div>
      <p className="text-2xl font-semibold leading-tight break-words">{value}</p>
      {sub && <div className="text-xs text-ink-soft -mt-1">{sub}</div>}
    </div>
  )
}

const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}%`)
const monthFmt = new Intl.DateTimeFormat('it-IT', { month: 'short', timeZone: 'UTC' })
const monthLongFmt = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const bucketDate = (key: string) => new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7) || 1) - 1, 1))

export function BusinessOverview({
  orders,
  clients,
  services,
  tz,
  today,
}: {
  orders: Order[]
  clients: Client[]
  services: Service[]
  tz: string
  today: string
}) {
  const [kind, setKind] = useState<PeriodKind>('this_month')
  const [custom, setCustom] = useState<{ from?: string; to?: string }>({})
  const [gran, setGran] = useState<Granularity>('month')
  const [metric, setMetric] = useState<ServiceMetric>('commissions')

  const range = useMemo(() => resolvePeriod(kind, today, custom), [kind, today, custom])
  const rev = useMemo(() => revenueStats(orders, range, tz), [orders, range, tz])
  const perf = useMemo(() => performance(orders, range, tz), [orders, range, tz])
  const ci = useMemo(() => clientInsights(orders, clients, range, tz), [orders, clients, range, tz])
  const ranking = useMemo(() => {
    const names = new Map(services.map((s) => [s.id, s.name]))
    return serviceRanking(orders, range, tz, metric).map((r) => ({ ...r, name: (r.serviceId && names.get(r.serviceId)) || r.name }))
  }, [orders, services, range, tz, metric])
  const series = useMemo(() => revenueSeries(orders, range, tz, gran, today), [orders, range, tz, gran, today])

  const best = ranking[0]
  const metricUnit = metric === 'commissions' ? 'commissioni' : 'asset'
  const rangeText =
    range.from && range.to
      ? `${formatDateLong(range.from)} – ${formatDateLong(range.to)}`
      : range.from
        ? `dal ${formatDateLong(range.from)}`
        : range.to
          ? `fino al ${formatDateLong(range.to)}`
          : 'Tutto lo storico'
  const rankMax = Math.max(1, ...ranking.map((r) => r.value))

  return (
    <section aria-labelledby="bo-title" className="mt-10">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between mb-4">
        <div>
          <h2 id="bo-title" className="text-2xl font-semibold">
            Business Overview
          </h2>
          <p className="text-sm text-ink-soft mt-0.5">{rangeText}</p>
        </div>
        <Segmented label="Periodo" value={kind} onChange={setKind} options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABEL[p] }))} />
      </div>
      {kind === 'custom' && (
        <div className="card p-3 mb-4 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs font-semibold text-ink-soft">
            Dal
            <input
              type="date"
              value={custom.from ?? ''}
              onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value || undefined }))}
              className="h-11 rounded-xl border border-line bg-white px-3 text-sm text-ink"
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-ink-soft">
            Al
            <input
              type="date"
              value={custom.to ?? ''}
              onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value || undefined }))}
              className="h-11 rounded-xl border border-line bg-white px-3 text-sm text-ink"
            />
          </label>
          <p className="text-xs text-ink-soft pb-3">Estremi inclusi. Lascia vuoto un campo per un intervallo aperto.</p>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Kpi
          icon={Euro}
          label="Total Revenue"
          tone="bg-lavender text-deep-purple"
          value={formatEUR(rev.generated)}
          sub={
            <ul className="grid gap-0.5">
              <li>
                {rev.generatedCount} ordini ricevuti
              </li>
              <li>
                Da completati: <strong className="text-ink">{formatEUR(rev.completed)}</strong>
              </li>
              <li>
                Da consegnati: <strong className="text-ink">{formatEUR(rev.delivered)}</strong>
              </li>
            </ul>
          }
        />
        <Kpi icon={CheckCircle2} label="Completed" tone="bg-mint text-mint-ink" value={rev.completedCount} sub="Commissioni finite nel periodo" />
        <Kpi
          icon={Percent}
          label="Completion Rate"
          tone="bg-sky text-sky-ink"
          value={pct(perf.completionRate)}
          sub={`${perf.completed} di ${perf.total} ricevute nel periodo`}
        />
        <Kpi icon={Users} label="Total Clients" tone="bg-peach text-peach-ink" value={ci.total} sub={`+${ci.newInPeriod} nuovi nel periodo`} />
        <Kpi
          icon={Repeat}
          label="Returning Clients"
          tone="bg-butter text-butter-ink"
          value={ci.returning}
          sub={`${pct(ci.returningRate)} dei ${ci.active} clienti attivi`}
        />
        <Kpi
          icon={Crown}
          label="Best Selling"
          tone="bg-rose text-rose-ink"
          value={<span className="text-lg">{best ? best.name : '—'}</span>}
          sub={best ? `${best.value} ${metricUnit}` : 'Nessuna vendita nel periodo'}
        />
      </div>

      <div className="mt-4 grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4 items-start">
        <div className="card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-semibold">Revenue Chart</h3>
              <p className="text-xs text-ink-soft">Fatturato generato (per data di creazione). In viola scuro: dentro il periodo.</p>
            </div>
            <Segmented
              label="Vista"
              value={gran}
              onChange={setGran}
              options={[
                { value: 'month', label: 'Monthly' },
                { value: 'year', label: 'Yearly' },
              ]}
            />
          </div>
          <ColumnChart
            ariaLabel="Fatturato generato nel tempo"
            data={series.map((b) => ({
              key: b.key,
              label: gran === 'month' ? monthFmt.format(bucketDate(b.key)) : b.key,
              value: b.generated,
              highlight: b.inPeriod,
              tooltip: (
                <>
                  <p className="font-semibold text-ink capitalize">{gran === 'month' ? monthLongFmt.format(bucketDate(b.key)) : b.key}</p>
                  <p className="text-ink-soft">
                    Generato <strong className="text-ink">{formatEUR(b.generated)}</strong> · {b.count} ordini
                  </p>
                  <p className="text-ink-soft">
                    Da completati <strong className="text-ink">{formatEUR(b.completed)}</strong>
                  </p>
                </>
              ),
            }))}
          />
          <TableView
            caption="Fatturato per periodo"
            head={[gran === 'month' ? 'Mese' : 'Anno', 'Ordini', 'Generato', 'Da completati']}
            rows={series.map((b) => [
              gran === 'month' ? monthLongFmt.format(bucketDate(b.key)) : b.key,
              b.count,
              formatEUR(b.generated),
              formatEUR(b.completed),
            ])}
          />
        </div>

        <div className="grid gap-4">
          <div className="card p-5">
            <h3 className="text-lg font-semibold">Commission Performance</h3>
            <p className="text-xs text-ink-soft mb-4">
              <strong className="text-ink">{perf.total}</strong> commissioni ricevute nel periodo, e il loro stato oggi.
            </p>
            {perf.total === 0 ? (
              <p className="text-sm text-ink-soft rounded-xl bg-canvas p-4 text-center">Nessuna commissione ricevuta in questo periodo.</p>
            ) : (
              <SegmentBar
                ariaLabel={`${perf.completed} completate, ${perf.inProgress} in lavorazione, ${perf.waiting} in attesa`}
                segments={[
                  { key: 'done', label: 'Completate', value: perf.completed, color: SERIES.done },
                  { key: 'progress', label: 'In lavorazione', value: perf.inProgress, color: SERIES.progress },
                  { key: 'waiting', label: 'In attesa', value: perf.waiting, color: SERIES.waiting },
                ]}
              />
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-lg font-semibold mb-3">Client Insights</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-ink-soft">Clienti totali</dt>
                <dd className="text-xl font-semibold tabular-nums">{ci.total}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-soft">Nuovi nel periodo</dt>
                <dd className="text-xl font-semibold tabular-nums">{ci.newInPeriod}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-soft">Attivi nel periodo</dt>
                <dd className="text-xl font-semibold tabular-nums">{ci.active}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-soft">Ricorrenti</dt>
                <dd className="text-xl font-semibold tabular-nums">
                  {ci.returning} <span className="text-sm font-medium text-ink-soft">{pct(ci.returningRate)}</span>
                </dd>
              </div>
            </dl>
            <div className="mt-3 h-2 rounded-full bg-lavender-light overflow-hidden" aria-hidden>
              <div className="h-full rounded-full" style={{ width: `${(ci.returningRate ?? 0) * 100}%`, background: SERIES.primary }} />
            </div>
            <p className="text-xs text-ink-soft mt-2">Ricorrente = almeno 2 commissioni (non bozze) fino alla fine del periodo.</p>
          </div>
        </div>
      </div>

      <div className="card p-5 mt-4">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-semibold">Best Selling Service</h3>
            <p className="text-xs text-ink-soft">
              Classifica per {metric === 'commissions' ? 'numero di commissioni che includono il servizio' : 'numero di asset venduti'}.
            </p>
          </div>
          <Segmented
            label="Metrica"
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'commissions', label: 'By commissions' },
              { value: 'assets', label: 'By assets sold' },
            ]}
          />
        </div>
        {ranking.length === 0 ? (
          <p className="text-sm text-ink-soft rounded-xl bg-canvas p-4 text-center">Nessun servizio venduto in questo periodo.</p>
        ) : (
          <ol className="grid gap-2.5 sm:grid-cols-2 sm:gap-x-8">
            {ranking.slice(0, 6).map((r, i) => (
              <li key={r.key} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
                <span className="text-xs font-semibold text-ink-soft tabular-nums">{i + 1}</span>
                <span className="text-sm font-semibold truncate" title={r.name}>
                  {r.name}
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {r.value} <span className="text-xs font-medium text-ink-soft">{metricUnit}</span>
                </span>
                <span />
                <div className="col-span-2 h-1.5 rounded-full bg-lavender-light overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${(r.value / rankMax) * 100}%`, background: SERIES.primary }} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}

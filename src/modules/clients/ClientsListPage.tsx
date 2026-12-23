import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, BookUser, SearchX } from 'lucide-react'
import { db } from '@/db/db'
import { PageHeader } from '@/ui/PageHeader'
import { Button } from '@/ui/Button'
import { SearchInput } from '@/ui/Field'
import { EmptyState, Swatch, Tabs, Tag } from '@/ui/misc'
import { useT } from '@/i18n'
import { ClientFormModal } from './ClientFormModal'
import { ClientLinkChips } from './ClientLinks'
import { clientName, clientPalettes, filterClients, formatDate, initials, orderStats, type ClientFilter } from './clientLogic'

const TONES = ['lavender', 'mint', 'peach', 'sky', 'butter', 'rose'] as const
const toneFor = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length]
const AVATAR: Record<(typeof TONES)[number], string> = {
  lavender: 'bg-lavender text-deep-purple',
  mint: 'bg-mint text-mint-ink',
  peach: 'bg-peach text-peach-ink',
  sky: 'bg-sky text-sky-ink',
  butter: 'bg-butter text-butter-ink',
  rose: 'bg-rose text-rose-ink',
}

/** Swatches shown on a card before the rest becomes “+N”. */
const MAX_COLORS = 8

export function ClientsListPage() {
  const { t, tp } = useT()
  const nav = useNavigate()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ClientFilter>('active')
  const [params, setParams] = useSearchParams()
  const [creating, setCreatingState] = useState(params.get('new') === '1')
  const setCreating = (v: boolean) => {
    setCreatingState(v)
    if (!v && params.has('new')) setParams({}, { replace: true })
  }

  const clients = useLiveQuery(() => db.clients.toArray(), [])
  const orders = useLiveQuery(() => db.orders.toArray(), [])
  const saved = useLiveQuery(() => db.palettes.toArray(), [])
  const palettes = useMemo(() => clientPalettes(orders ?? [], saved), [orders, saved])
  const stats = useMemo(() => orderStats(orders ?? []), [orders])
  const activeCount = clients?.filter((c) => !c.archived).length ?? 0
  const archivedCount = clients?.filter((c) => c.archived).length ?? 0
  const shown = useMemo(() => filterClients(clients ?? [], query, filter), [clients, query, filter])

  return (
    <div>
      <PageHeader
        eyebrow={t('clients.list.eyebrow')}
        title={t('clients.list.title')}
        description={t('clients.list.description')}
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            {t('clients.action.new')}
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center mb-6">
        <SearchInput value={query} onChange={setQuery} placeholder={t('clients.list.searchPlaceholder')} className="flex-1" />
        <Tabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'active', label: t('clients.status.active'), count: activeCount },
            { value: 'archived', label: t('clients.status.archived'), count: archivedCount },
          ]}
        />
      </div>

      {clients && shown.length === 0 ? (
        clients.length === 0 ? (
          <EmptyState
            icon={BookUser}
            title={t('clients.list.emptyTitle')}
            description={t('clients.list.emptyDescription')}
            action={<Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>{t('clients.action.new')}</Button>}
          />
        ) : (
          <EmptyState
            icon={SearchX}
            title={t('clients.list.noneFoundTitle')}
            description={query ? t('clients.list.noneFoundQuery') : filter === 'archived' ? t('clients.list.noneArchived') : t('clients.list.noneActive')}
          />
        )
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => {
            const s = stats.get(c.id)
            const colors = palettes.get(c.id) ?? []
            const tone = toneFor(c.code)
            return (
              <li
                key={c.id}
                className={`card p-4 flex flex-col gap-3 transition-transform hover:-translate-y-0.5 hover:border-soft-purple ${c.archived ? 'opacity-70' : ''}`}
              >
                <Link to={`/clients/${c.id}`} className="group flex gap-4 items-center min-h-[44px]">
                  <span className={`grid place-items-center size-14 shrink-0 rounded-full font-display text-xl font-semibold ${AVATAR[tone]}`}>
                    {initials(clientName(c))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold tracking-wider text-ink-soft">{c.code}</span>
                      {c.archived && <Tag tone="plain">{t('clients.status.archived')}</Tag>}
                    </span>
                    <span className="block font-display text-lg font-semibold leading-tight truncate group-hover:text-deep-purple">{clientName(c)}</span>
                    {c.discord && <span className="block text-sm text-ink-soft truncate">Discord: {c.discord}</span>}
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                      <span className="inline-flex items-baseline gap-1.5">
                        <b className="text-ink tabular-nums">{s?.count ?? 0}</b>
                        <span>{tp('clients.list.orders', s?.count ?? 0)}</span>
                      </span>
                      <span>{t('clients.list.last', { date: formatDate(s?.last) })}</span>
                    </span>
                  </span>
                </Link>
                {colors.length > 0 && (
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs text-ink-soft">{t('clients.list.palette')}</span>
                    <ul className="flex flex-wrap items-center gap-1.5" aria-label={t('clients.list.palette')}>
                      {colors.slice(0, MAX_COLORS).map((p) => (
                        <li key={p.id} className="flex" title={p.name ? `${p.name} · ${p.hex}` : p.hex}>
                          <Swatch hex={p.hex} size="size-6" />
                          <span className="sr-only">{p.name || p.hex}</span>
                        </li>
                      ))}
                      {colors.length > MAX_COLORS && <li className="text-xs text-ink-soft tabular-nums">+{colors.length - MAX_COLORS}</li>}
                    </ul>
                  </div>
                )}
                <ClientLinkChips links={c.links} max={4} />
              </li>
            )
          })}
        </ul>
      )}

      <ClientFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(c) => {
          setCreating(false)
          nav(`/clients/${c.id}`)
        }}
      />
    </div>
  )
}

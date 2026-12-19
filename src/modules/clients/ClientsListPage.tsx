import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, BookUser, SearchX } from 'lucide-react'
import { db } from '@/db/db'
import { PageHeader } from '@/ui/PageHeader'
import { Button } from '@/ui/Button'
import { SearchInput } from '@/ui/Field'
import { EmptyState, Tabs, Tag } from '@/ui/misc'
import { ClientFormModal } from './ClientFormModal'
import { ClientLinkChips } from './ClientLinks'
import { clientName, filterClients, formatDate, initials, orderStats, type ClientFilter } from './clientLogic'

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

export function ClientsListPage() {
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
  const stats = useMemo(() => orderStats(orders ?? []), [orders])
  const activeCount = clients?.filter((c) => !c.archived).length ?? 0
  const archivedCount = clients?.filter((c) => c.archived).length ?? 0
  const shown = useMemo(() => filterClients(clients ?? [], query, filter), [clients, query, filter])

  return (
    <div>
      <PageHeader
        eyebrow="Rubrica"
        title="Clients"
        description="La tua rubrica di committenti: contatti, storico commissioni e palette usate."
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            New Client
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center mb-6">
        <SearchInput value={query} onChange={setQuery} placeholder="Cerca per nome, codice, Discord, link…" className="flex-1" />
        <Tabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'active', label: 'Active', count: activeCount },
            { value: 'archived', label: 'Archived', count: archivedCount },
          ]}
        />
      </div>

      {clients && shown.length === 0 ? (
        clients.length === 0 ? (
          <EmptyState
            icon={BookUser}
            title="La rubrica è vuota"
            description="Aggiungi il tuo primo cliente per iniziare a collegare le commissioni."
            action={<Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>New Client</Button>}
          />
        ) : (
          <EmptyState
            icon={SearchX}
            title="Nessun cliente trovato"
            description={query ? 'Prova con un altro termine di ricerca.' : filter === 'archived' ? 'Nessun cliente archiviato.' : 'Nessun cliente attivo.'}
          />
        )
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => {
            const s = stats.get(c.id)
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
                      {c.archived && <Tag tone="plain">Archived</Tag>}
                    </span>
                    <span className="block font-display text-lg font-semibold leading-tight truncate group-hover:text-deep-purple">{clientName(c)}</span>
                    {c.discord && <span className="block text-sm text-ink-soft truncate">Discord: {c.discord}</span>}
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                      <span>
                        <b className="text-ink tabular-nums">{s?.count ?? 0}</b> ordini
                      </span>
                      <span>Ultimo: {formatDate(s?.last)}</span>
                    </span>
                  </span>
                </Link>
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

import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, Layers, Pencil, Plus } from 'lucide-react'
import { db } from '@/db/db'
import { servicesRepo } from '@/db/repos'
import { CATEGORY_LABEL, type Category, type Service } from '@/db/types'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { SearchInput, Select } from '@/ui/Field'
import { EmptyState, Tag, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { filterServices, type StatusFilter } from './helpers'
import { ServiceModal } from './ServiceModal'

const CATS: Category[] = ['ych', 'custom', 'badge']
const TONE = { ych: 'peach', custom: 'sky', badge: 'mint' } as const

export function ServicesPage() {
  const toast = useToast()
  const all = useLiveQuery(() => db.services.toArray(), [], [] as Service[])
  const items = useLiveQuery(() => db.catalogItems.toArray(), [], [])
  const imgOf = useMemo(() => new Map(items.map((i) => [i.id, i.imageFileId])), [items])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('active')
  const [cat, setCat] = useState<Category | ''>('')
  const [editing, setEditing] = useState<Service>()
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState<Service>()

  const shown = useMemo(() => filterServices(all, query, status).filter((s) => !cat || s.category === cat), [all, query, status, cat])

  const toggle = async (s: Service) => {
    await servicesRepo.setArchived(s.id, s.status === 'active')
    toast(s.status === 'active' ? 'Servizio archiviato' : 'Servizio ripristinato')
    setConfirm(undefined)
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <SearchInput className="flex-1 min-w-52" value={query} onChange={setQuery} placeholder="Cerca servizio…" />
        <Select className="w-44" value={cat} onChange={(e) => setCat(e.target.value as Category | '')} aria-label="Categoria">
          <option value="">Tutte le categorie</option>
          {CATS.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </Select>
        <Select className="w-36" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} aria-label="Stato">
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </Select>
        <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
          New Service
        </Button>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={all.length ? 'Nessun servizio trovato' : 'Nessun servizio ancora'}
          description="Un servizio è un'offerta vendibile (es. “YCH — Summer Emotes”) che raggruppa design del catalogo. Serve per creare le commissioni."
          action={<Button onClick={() => setAdding(true)}>New Service</Button>}
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((s) => (
            <article key={s.id} className={`card p-4 grid gap-3 ${s.status === 'archived' ? 'opacity-70' : ''}`}>
              <div className="flex gap-3">
                <Thumb fileId={s.coverFileId ?? imgOf.get(s.catalogItemIds[0])} fit="cover" className="size-20 !rounded-2xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap gap-1.5 mb-1">
                    <Tag tone={TONE[s.category]}>{CATEGORY_LABEL[s.category]}</Tag>
                    {s.status === 'archived' && <Tag tone="plain">Archived</Tag>}
                  </div>
                  <h3 className="font-semibold leading-tight">{s.name}</h3>
                  <p className="text-xs text-ink-soft mt-0.5">
                    {s.code} · {s.catalogItemIds.length} design{s.price !== undefined && ` · €${s.price}/asset`}
                  </p>
                </div>
              </div>
              {s.catalogItemIds.length > 0 && (
                <div className="flex -space-x-2">
                  {s.catalogItemIds.slice(0, 8).map((id) => (
                    <Thumb key={id} fileId={imgOf.get(id)} className="size-9 !rounded-full ring-2 ring-white" />
                  ))}
                  {s.catalogItemIds.length > 8 && (
                    <span className="grid place-items-center size-9 rounded-full bg-lavender text-xs font-bold text-deep-purple ring-2 ring-white">
                      +{s.catalogItemIds.length - 8}
                    </span>
                  )}
                </div>
              )}
              {s.description && <p className="text-sm text-ink-soft line-clamp-2">{s.description}</p>}
              <div className="flex gap-1 -mb-1">
                <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} onClick={() => setEditing(s)}>
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={s.status === 'active' ? <Archive className="size-4" /> : <ArchiveRestore className="size-4" />}
                  onClick={() => (s.status === 'active' ? setConfirm(s) : toggle(s))}
                >
                  {s.status === 'active' ? 'Archive' : 'Restore'}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ServiceModal
        open={adding || !!editing}
        service={editing}
        defaultCategory={cat || 'ych'}
        onClose={() => {
          setAdding(false)
          setEditing(undefined)
        }}
      />
      <ConfirmDialog
        open={!!confirm}
        title="Archiviare il servizio?"
        confirmLabel="Archivia"
        onConfirm={() => confirm && toggle(confirm)}
        onCancel={() => setConfirm(undefined)}
      >
        <p>
          <b>{confirm?.name}</b> non sarà più proposto nelle nuove commissioni. Le commissioni esistenti restano intatte.
        </p>
      </ConfirmDialog>
    </div>
  )
}

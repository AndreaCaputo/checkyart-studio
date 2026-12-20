import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, Copy, FolderInput, Layers, Pencil, Plus, Settings2, Trash2, Users } from 'lucide-react'
import { db } from '@/db/db'
import { validatePrefix } from '@/db/codes'
import { servicesRepo } from '@/db/repos'
import { ASSET_TYPE_LABEL, SERVICE_STATUS_LABEL, type CatalogItem, type Order, type Service, type ServiceCategory, type ServiceStatus } from '@/db/types'
import { queueByService, type ServiceQueue } from '@/lib/queue'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Select } from '@/ui/Field'
import { EmptyState, Tag } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { resolveCategoryParam, servicesOfCategory } from './assets'
import { CategoryManager } from './CategoryManager'
import { formatPrice } from './naming'
import { reorderSubset } from './order'
import { DragHandle, Menu, ServiceCover, STATUS_TONE, StatusSwitch } from './parts'
import { useSortable } from './useSortable'

/** Services grouped by macro-category, VGen-style rows with drag & drop order. */
export function ServicesPage() {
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
      toast('Ordinamento non salvato', 'error')
    })
  })

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn()
      toast(ok)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Operazione non riuscita', 'error')
    }
  }

  const restore = async (s: Service) => {
    const err = await validatePrefix(s.prefix, { serviceId: s.id })
    if (err) {
      toast(`${err} Cambia il prefisso prima di ripristinarlo.`, 'error')
      navigate(`/catalog/services/${s.id}`)
      return
    }
    await run(() => servicesRepo.setStatus(s.id, 'draft'), `${s.name} ripristinato come Draft`)
  }

  const doDelete = async () => {
    if (!deleting) return
    setBusy(true)
    await run(() => servicesRepo.remove(deleting.id), 'Servizio eliminato')
    setBusy(false)
    setDeleting(undefined)
  }

  if (!categories) return <p className="text-sm text-ink-soft">Caricamento…</p>

  const rowProps = (s: Service) => ({
    service: s,
    queue: queue.get(s.id),
    fallbackFileId: imgOf.get(s.catalogItemIds.find((id) => imgOf.get(id)) ?? ''),
    categories: activeCats,
    categoryName: categories.find((c) => c.id === s.categoryId)?.name,
    onStatus: (st: ServiceStatus) => run(() => servicesRepo.setStatus(s.id, st), `${s.name}: ${SERVICE_STATUS_LABEL[st]}`),
    onDuplicate: () => run(() => servicesRepo.duplicate(s.id), `Duplicato come Draft: ${s.name} (copia)`),
    onMove: (c: ServiceCategory) => run(() => servicesRepo.moveToCategory(s.id, c.id), `Spostato in ${c.name}`),
    onArchive: () => run(() => servicesRepo.setStatus(s.id, 'archived'), `${s.name} archiviato`),
    onRestore: () => restore(s),
    onDelete: () => setDeleting(s),
  })

  return (
    <div className="grid gap-6">
      {/* Category tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Categorie" className="flex flex-wrap gap-2 flex-1">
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
              ({category.name.toUpperCase()}) · archiviata
            </span>
          )}
        </div>
        <Button variant="ghost" icon={<Settings2 className="size-4" />} onClick={() => setManaging(true)}>
          Manage categories
        </Button>
        <Button icon={<Plus className="size-4" />} disabled={!catId} onClick={() => navigate(`/catalog/services/new?category=${catId}`)}>
          New Service
        </Button>
      </div>

      {!catId ? (
        <EmptyState
          icon={Layers}
          title="Nessuna categoria"
          description="Crea una macro-categoria (es. YCH, CUSTOM, BADGES) per organizzare i servizi."
          action={<Button onClick={() => setManaging(true)}>Manage categories</Button>}
        />
      ) : visibleIds.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No services yet"
          description={`Nessun servizio attivo in ${category?.name ?? 'questa categoria'}. Un servizio raggruppa i design che vendi, con prezzo, slot e prefisso dei codici.`}
          action={
            <Button icon={<Plus className="size-4" />} onClick={() => navigate(`/catalog/services/new?category=${catId}`)}>
              CREATE SERVICE
            </Button>
          }
        />
      ) : (
        <div>
          <p className="text-xs text-ink-soft mb-2">Trascina dai sei puntini per riordinare: lo stesso ordine viene usato nel wizard New Commission.</p>
          <ul ref={sortable.containerRef} className="grid gap-2.5">
            {visibleIds.map((id) => {
              const s = byId.get(id)
              if (!s) return null
              return (
                <li key={id} ref={sortable.rowRef(id)} style={sortable.rowStyle(id)}>
                  <ServiceRow {...rowProps(s)} dragging={sortable.draggingId === id} handle={<DragHandle label={`Riordina ${s.name}`} active={sortable.draggingId === id} {...sortable.handleProps(id)} />} />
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
            <Archive className="size-4" /> {showArchived ? 'Nascondi' : 'Mostra'} archiviati ({archived.length})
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
        open={!!deleting}
        danger
        busy={busy}
        title="Eliminare il servizio?"
        confirmLabel="Elimina definitivamente"
        onConfirm={doDelete}
        onCancel={() => setDeleting(undefined)}
      >
        <p>
          <b>{deleting?.name}</b> verrà eliminato definitivamente. I suoi {deleting?.catalogItemIds.length ?? 0} design restano nel catalogo e le commissioni
          esistenti mantengono il nome del servizio.
        </p>
        <p>Se vuoi solo toglierlo dalle nuove commissioni, archivialo.</p>
      </ConfirmDialog>
    </div>
  )
}

/* ================= Row ================= */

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
  const isArchived = s.status === 'archived'
  const moveTargets = categories.filter((c) => c.id !== s.categoryId)
  return (
    <article
      className={`card flex flex-wrap xl:flex-nowrap items-center gap-x-3 gap-y-2 p-2 pr-3 min-h-20 transition-shadow ${
        dragging ? 'shadow-xl ring-2 ring-deep-purple' : 'hover:border-soft-purple'
      } ${isArchived ? 'opacity-75' : ''}`}
    >
      {handle ?? <span className="w-2" />}
      <Link to={`/catalog/services/${s.id}`} className="shrink-0" aria-label={`Modifica ${s.name}`} tabIndex={-1}>
        <ServiceCover service={s} fallbackFileId={fallbackFileId} className="w-28 sm:w-32" />
      </Link>

      <div className="flex-1 min-w-48">
        <Link to={`/catalog/services/${s.id}`} className="text-base font-semibold leading-snug hover:text-deep-purple">
          {s.name}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
          <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_TONE[s.status]}`}>{SERVICE_STATUS_LABEL[s.status]}</span>
          {categoryName && <span className="rounded-full bg-lavender-light px-2 py-0.5 font-bold text-deep-purple">({categoryName.toUpperCase()})</span>}
          <span className="font-bold text-deep-purple tracking-wider">{s.prefix}</span>
          <span>{ASSET_TYPE_LABEL[s.assetType]}</span>
          <span>· {s.catalogItemIds.length} design</span>
          <span className="font-semibold text-ink">· {formatPrice(s.price, 'prezzo libero')}{s.price !== undefined && '/asset'}</span>
        </div>
      </div>

      <QueueBadge queue={queue} />

      <div className="flex items-center gap-1.5 ml-auto">
        {isArchived ? (
          <Button variant="secondary" icon={<ArchiveRestore className="size-4" />} onClick={onRestore}>
            Restore
          </Button>
        ) : (
          <>
            <span className="hidden xl:block">
              <StatusSwitch value={s.status} onChange={onStatus} compact />
            </span>
            <Select
              className="xl:hidden !w-auto !h-11 font-semibold"
              value={s.status}
              aria-label="Stato"
              onChange={(e) => onStatus(e.target.value as ServiceStatus)}
            >
              {(['open', 'closed', 'draft'] as const).map((st) => (
                <option key={st} value={st}>
                  {SERVICE_STATUS_LABEL[st]}
                </option>
              ))}
            </Select>
          </>
        )}
        <Link
          to={`/catalog/services/${s.id}`}
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-11 text-sm font-semibold text-deep-purple bg-lavender-light hover:bg-lavender"
        >
          <Pencil className="size-4" /> Edit
        </Link>
        <Menu
          label={`Altre azioni per ${s.name}`}
          sections={[
            { items: [{ label: 'Duplicate', icon: <Copy className="size-4" />, onSelect: onDuplicate }] },
            ...(moveTargets.length
              ? [{ title: 'Move to Category', items: moveTargets.map((c) => ({ label: c.name, icon: <FolderInput className="size-4" />, onSelect: () => onMove(c) })) }]
              : []),
            {
              items: [
                isArchived
                  ? { label: 'Restore', icon: <ArchiveRestore className="size-4" />, onSelect: onRestore }
                  : { label: 'Archive', icon: <Archive className="size-4" />, onSelect: onArchive },
                { label: 'Delete', icon: <Trash2 className="size-4" />, onSelect: onDelete, danger: true },
              ],
            },
          ]}
        />
      </div>
    </article>
  )
}

function QueueBadge({ queue }: { queue?: ServiceQueue }) {
  if (!queue) return null
  const slotText = queue.slots === undefined ? 'Slot illimitati' : queue.full ? `Full · ${queue.slots}/${queue.slots}` : `${queue.free}/${queue.slots} slot liberi`
  return (
    <div className="flex flex-col items-start md:items-end gap-1 text-xs shrink-0 md:w-36">
      <Tag tone={queue.full ? 'rose' : queue.slots === undefined ? 'plain' : 'mint'}>{slotText}</Tag>
      <span className="inline-flex items-center gap-1 text-ink-soft" title="Coda: commissioni attive · in attesa">
        <Users className="size-3.5" />
        {queue.active} attive · {queue.waiting} in coda
      </span>
    </div>
  )
}

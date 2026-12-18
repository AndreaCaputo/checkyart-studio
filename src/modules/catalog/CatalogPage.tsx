import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, Images, Pencil, Plus, Upload } from 'lucide-react'
import { db } from '@/db/db'
import { catalogRepo } from '@/db/repos'
import { saveFile } from '@/db/files'
import { CATEGORY_LABEL, type CatalogItem, type Category } from '@/db/types'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Select, SearchInput } from '@/ui/Field'
import { EmptyState, Tabs, Tag, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { allTags, cleanFilename, filterCatalog, type StatusFilter } from './helpers'
import { ItemModal } from './ItemModal'

const CATS: Category[] = ['ych', 'custom', 'badge']
const isCat = (v: string | null): v is Category => v === 'ych' || v === 'custom' || v === 'badge'

export function CatalogPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [category, setCategory] = useState<Category>(() => {
    const c = params.get('category')
    return isCat(c) ? c : 'ych'
  })
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const [status, setStatus] = useState<StatusFilter>('active')
  const [editing, setEditing] = useState<CatalogItem | undefined>()
  const [adding, setAdding] = useState(params.get('new') === '1')
  const [confirm, setConfirm] = useState<CatalogItem>()
  const [dragOver, setDragOver] = useState(false)
  const [importing, setImporting] = useState(false)
  const bulkInput = useRef<HTMLInputElement>(null)

  const all = useLiveQuery(() => db.catalogItems.toArray(), [], [] as CatalogItem[])

  const counts = useMemo(
    () => Object.fromEntries(CATS.map((c) => [c, filterCatalog(all, { category: c, status: 'active' }).length])) as Record<Category, number>,
    [all],
  )
  const inCategory = useMemo(() => all.filter((i) => i.category === category), [all, category])
  const tags = useMemo(() => allTags(inCategory), [inCategory])
  const shown = useMemo(
    () => filterCatalog(all, { category, query, tag: tag || undefined, status }),
    [all, category, query, tag, status],
  )

  const clearNewParams = () => {
    if (params.has('new') || params.has('category')) setParams({}, { replace: true })
  }
  const closeModal = () => {
    setAdding(false)
    setEditing(undefined)
    clearNewParams()
  }

  const bulkImport = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (!imgs.length) return
    setImporting(true)
    try {
      for (const f of imgs) {
        const imageFileId = await saveFile(f, 'catalog', f.name)
        await catalogRepo.create({ category, name: cleanFilename(f.name), description: '', imageFileId })
      }
      toast(`Importati ${imgs.length} asset in ${CATEGORY_LABEL[category]} — ora rinominali`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Import non riuscito', 'error')
    } finally {
      setImporting(false)
    }
  }

  const doArchive = async (item: CatalogItem) => {
    await catalogRepo.setArchived(item.id, item.status === 'active')
    toast(item.status === 'active' ? 'Archiviato' : 'Ripristinato')
    setConfirm(undefined)
    setEditing(undefined)
  }
  const onToggle = (item: CatalogItem) => {
    if (item.status === 'active') setConfirm(item)
    else void doArchive(item)
  }

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragOver(true)
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        void bulkImport(Array.from(e.dataTransfer.files))
      }}
      className={`rounded-3xl transition-colors ${dragOver ? 'ring-2 ring-deep-purple ring-offset-4 bg-lavender-light/50' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <Tabs
          value={category}
          onChange={(c) => {
            setCategory(c)
            setTag('')
          }}
          options={CATS.map((c) => ({ value: c, label: CATEGORY_LABEL[c], count: counts[c] }))}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-6">
        <SearchInput className="flex-1 min-w-52" value={query} onChange={setQuery} placeholder="Cerca per nome, codice, tag, descrizione…" />
        <Select className="w-40" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Filtra per tag">
          <option value="">Tutti i tag</option>
          {tags.map((t) => (
            <option key={t} value={t}>
              #{t}
            </option>
          ))}
        </Select>
        <Select className="w-36" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} aria-label="Stato">
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </Select>
        <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => bulkInput.current?.click()} disabled={importing}>
          {importing ? 'Importo…' : 'Bulk import'}
        </Button>
        <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
          Add Catalog Asset
        </Button>
        <input
          ref={bulkInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void bulkImport(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={Images}
          title={all.length === 0 ? 'Il tuo catalogo è vuoto' : 'Nessun asset trovato'}
          description={
            all.length === 0
              ? `Trascina qui più immagini per creare una bozza per ognuna in ${CATEGORY_LABEL[category]}, oppure aggiungi un asset.`
              : 'Prova a cambiare ricerca, tag o stato.'
          }
          action={<Button onClick={() => setAdding(true)}>Add Catalog Asset</Button>}
        />
      ) : (
        <div className="grid gap-5 grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {shown.map((item) => (
            <article key={item.id} className={`card overflow-hidden group ${item.status === 'archived' ? 'opacity-70' : ''}`}>
              <button type="button" onClick={() => setEditing(item)} className="block w-full text-left" aria-label={`Modifica ${item.name}`}>
                <div className="aspect-square bg-lavender-light p-3 relative">
                  <Thumb fileId={item.imageFileId} alt={item.name} className="size-full !rounded-2xl !bg-transparent" />
                  <span className="absolute top-2 left-2 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-bold tracking-wide text-deep-purple">
                    {item.code}
                  </span>
                  {item.status === 'archived' && (
                    <span className="absolute top-2 right-2 rounded-full bg-ink/70 px-2 py-0.5 text-xs text-white">Archived</span>
                  )}
                </div>
                <div className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold leading-tight truncate">{item.name}</h3>
                    {item.price !== undefined && <span className="text-sm font-bold text-deep-purple shrink-0">€{item.price}</span>}
                  </div>
                  {item.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {item.tags.slice(0, 3).map((t) => (
                        <Tag key={t} tone="plain">
                          #{t}
                        </Tag>
                      ))}
                      {item.tags.length > 3 && <Tag tone="plain">+{item.tags.length - 3}</Tag>}
                    </div>
                  )}
                </div>
              </button>
              <div className="flex gap-1 px-2.5 pb-2.5">
                <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} onClick={() => setEditing(item)}>
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={item.status === 'active' ? <Archive className="size-4" /> : <ArchiveRestore className="size-4" />}
                  onClick={() => onToggle(item)}
                >
                  {item.status === 'active' ? 'Archive' : 'Restore'}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ItemModal
        open={adding || !!editing}
        item={editing}
        defaultCategory={category}
        onClose={closeModal}
        onArchiveToggle={onToggle}
      />
      <ConfirmDialog
        open={!!confirm}
        title="Archiviare questo asset?"
        confirmLabel="Archivia"
        onConfirm={() => confirm && doArchive(confirm)}
        onCancel={() => setConfirm(undefined)}
      >
        <p>
          <b>{confirm?.name}</b> ({confirm?.code}) non comparirà più tra gli asset attivi, ma resterà nei servizi e nello storico. Potrai ripristinarlo.
        </p>
      </ConfirmDialog>
    </div>
  )
}

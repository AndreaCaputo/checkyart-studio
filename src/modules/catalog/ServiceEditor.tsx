import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Check, FolderSearch, Layers, Plus, Upload, X } from 'lucide-react'
import { db } from '@/db/db'
import { PREFIX_RE, peekAssetCode, validatePrefix } from '@/db/codes'
import { saveServiceWithDesigns } from './serviceSave'
import {
  ASSET_TYPE_LABEL,
  SERVICE_STATUS_LABEL,
  type AssetType,
  type CatalogItem,
  type Service,
  type ServiceCategory,
  type ServiceStatus,
} from '@/db/types'
import { Button } from '@/ui/Button'
import { Field, Input, SearchInput, Select, Textarea } from '@/ui/Field'
import { EmptyState, Tag, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { filterAssets, membership, nameClashes, relinkSameAs, resolveCategoryParam } from './assets'
import { ImageField } from './CoverField'
import { isPriceInput, parsePrice, parseSlots, previewCodes, sanitizePrefix, suggestPrefix } from './naming'
import { uuid } from '@/db/records'
import { DragHandle } from './parts'
import { PendingRow } from './PendingAssets'
import { pendingBlocker, preparePending, type PendingAsset } from './uploads'
import { useSortable } from './useSortable'

type Entry = { key: string; existingId: string } | { key: string; pending: PendingAsset }
const isPending = (e: Entry): e is { key: string; pending: PendingAsset } => 'pending' in e

const STATUSES: ServiceStatus[] = ['open', 'closed', 'draft', 'archived']

/** New Service (/catalog/services/new) and Edit Service (/catalog/services/:id), full page. */
export function ServiceEditor() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()

  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [])
  const allServices = useLiveQuery(() => db.services.toArray(), [], [] as Service[])
  const items = useLiveQuery(() => db.catalogItems.toArray(), [], [] as CatalogItem[])
  // undefined = loading, null = not found
  const service = useLiveQuery(async () => (id ? ((await db.services.get(id)) ?? null) : null), [id])

  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [assetType, setAssetType] = useState<AssetType>('emote')
  const [price, setPrice] = useState('')
  const [slots, setSlots] = useState('')
  const [status, setStatus] = useState<ServiceStatus>('open')
  const [description, setDescription] = useState('')
  const [prefix, setPrefix] = useState('')
  const [prefixTouched, setPrefixTouched] = useState(false)
  const [prefixErr, setPrefixErr] = useState<string | null>(null)
  const [peek, setPeek] = useState<string>()
  const [cover, setCover] = useState<{ file?: File; removed: boolean }>({ removed: false })
  const [linked, setLinked] = useState<Entry[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const inited = useRef(false)

  /* ---------- init ---------- */
  useEffect(() => {
    if (inited.current || !categories) return
    if (id) {
      if (!service) return
      setName(service.name)
      setCategoryId(service.categoryId)
      setAssetType(service.assetType)
      setPrice(service.price !== undefined ? String(service.price) : '')
      setSlots(service.slots !== undefined ? String(service.slots) : '')
      setStatus(service.status)
      setDescription(service.description)
      setPrefix(service.prefix)
      setPrefixTouched(true)
      setLinked(service.catalogItemIds.map((x) => ({ key: x, existingId: x })))
    } else {
      const active = categories.filter((c) => !c.archived)
      const cat = resolveCategoryParam(params.get('category'), active) ?? active[0]?.id ?? ''
      setCategoryId(cat)
      if (cat === 'cat-badges' || /badge/i.test(categories.find((c) => c.id === cat)?.name ?? '')) setAssetType('badge')
    }
    inited.current = true
  }, [categories, service, id, params])

  /* ---------- live prefix validation + next code ---------- */
  useEffect(() => {
    let alive = true
    const p = prefix
    if (!p) {
      setPrefixErr(null)
      setPeek(undefined)
      return
    }
    void Promise.all([validatePrefix(p, { serviceId: id }), PREFIX_RE.test(p) ? peekAssetCode(p) : Promise.resolve(undefined)]).then(
      ([err, next]) => {
        if (!alive) return
        setPrefixErr(err)
        setPeek(next)
      },
    )
    return () => {
      alive = false
    }
  }, [prefix, id, items.length])

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const member = useMemo(() => membership(allServices, categories ?? []), [allServices, categories])
  const pendings = linked.filter(isPending)
  const codes = previewCodes(peek, prefix, pendings.length)
  const codeOf = new Map(pendings.map((e, i) => [e.key, codes[i]]))
  const linkedIds = new Set(linked.map((e) => (isPending(e) ? '' : e.existingId)))
  const nameCandidates = linked.map((e) => (isPending(e) ? { id: e.key, name: e.pending.name } : { id: e.key, name: byId.get(e.existingId)?.name ?? '' }))

  const sortable = useSortable(
    linked.map((e) => e.key),
    (keys) => setLinked((cur) => keys.map((k) => cur.find((e) => e.key === k)!).filter(Boolean)),
  )

  const changeName = (v: string) => {
    setName(v)
    if (!prefixTouched && !id) setPrefix(sanitizePrefix(suggestPrefix(v)))
  }

  /* ---------- linked designs ---------- */
  const addFiles = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (!imgs.length) return
    const fresh = await preparePending(imgs, pendings.map((e) => e.pending))
    setLinked((cur) => [...cur, ...fresh.map((p) => ({ key: p.key, pending: p }))])
    const dupes = fresh.filter((p) => p.duplicates.length || p.sameAs).length
    if (dupes) toast(`${dupes} immagini sono già presenti: controlla gli avvisi nella lista.`, 'error')
  }
  const patchPending = (key: string, patch: Partial<PendingAsset>) =>
    setLinked((cur) => cur.map((e) => (e.key === key && isPending(e) ? { ...e, pending: { ...e.pending, ...patch } } : e)))
  const useExisting = (key: string, item: CatalogItem) =>
    setLinked((cur) => {
      const already = cur.some((e) => !isPending(e) && e.existingId === item.id)
      return relinkEntries(already ? cur.filter((e) => e.key !== key) : cur.map((e) => (e.key === key ? { key: item.id, existingId: item.id } : e)))
    })
  const removeEntry = (key: string) => setLinked((cur) => relinkEntries(cur.filter((e) => e.key !== key)))
  const toggleExisting = (assetId: string) =>
    setLinked((cur) =>
      cur.some((e) => !isPending(e) && e.existingId === assetId)
        ? cur.filter((e) => isPending(e) || e.existingId !== assetId)
        : [...cur, { key: assetId, existingId: assetId }],
    )

  /* ---------- save ---------- */
  const save = async () => {
    const errs: Record<string, string> = {}
    if (!name.trim()) errs.name = 'Il nome è obbligatorio.'
    if (!categoryId) errs.category = 'Scegli una categoria.'
    if (!isPriceInput(price)) errs.price = 'Prezzo non valido.'
    if (Number.isNaN(parseSlots(slots))) errs.slots = 'Gli slot devono essere un numero intero maggiore di 0 (o vuoto).'
    const pErr = await validatePrefix(prefix, { serviceId: id })
    if (pErr) errs.prefix = pErr
    const blocked = pendings.find((e) => pendingBlocker(e.pending))
    if (blocked) errs.linked = `${blocked.pending.name || 'Nuovo asset'}: ${pendingBlocker(blocked.pending)}`
    setErrors(errs)
    if (Object.keys(errs).length) {
      toast('Controlla i campi evidenziati.', 'error')
      return
    }
    setBusy(true)
    try {
      const { created } = await saveServiceWithDesigns({
        serviceId: service?.id,
        data: {
          name: name.trim(),
          categoryId,
          assetType,
          prefix,
          description: description.trim(),
          price: parsePrice(price),
          slots: parseSlots(slots),
          status,
        },
        linked: linked.map((e) => (isPending(e) ? { newAsset: { name: e.pending.name, file: e.pending.file } } : { existingId: e.existingId })),
        cover,
      })
      const n = created.length
      toast(service ? `Servizio aggiornato${n ? ` · ${n} nuovi asset` : ''}` : `Servizio creato${n ? ` con ${n} nuovi asset` : ''}`)
      navigate(`/catalog/services?category=${categoryId}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Salvataggio non riuscito', 'error')
      setBusy(false)
    }
  }

  /* ---------- render ---------- */
  if (id && service === null)
    return (
      <EmptyState
        icon={Layers}
        title="Servizio non trovato"
        description="Potrebbe essere stato eliminato."
        action={
          <Link to="/catalog/services" className="font-semibold text-deep-purple underline">
            Torna ai servizi
          </Link>
        }
      />
    )
  if (!categories || (id && !service)) return <p className="text-sm text-ink-soft">Caricamento…</p>

  const catOptions = categories.filter((c) => !c.archived || c.id === categoryId)
  const prefixChanged = !!service && prefix !== service.prefix

  return (
    <div className="grid gap-6 pb-24">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to={`/catalog/services${categoryId ? `?category=${categoryId}` : ''}`}
          className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-11 text-sm font-semibold text-ink-soft hover:bg-lavender-light hover:text-deep-purple"
        >
          <ArrowLeft className="size-4" /> Services
        </Link>
        <h2 className="text-2xl sm:text-3xl font-semibold">{service ? 'Edit Service' : 'New Service'}</h2>
        {service && <Tag tone="plain">{service.code}</Tag>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="card p-5 sm:p-6 grid gap-5 content-start">
          <Field label="Nome del servizio" error={errors.name}>
            <Input value={name} onChange={(e) => changeName(e.target.value)} placeholder="Es. YCH Summer Emotes" autoFocus={!id} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria" error={errors.category}>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {catOptions.map((c: ServiceCategory) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.archived ? ' (archiviata)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tipo di asset" hint="Decide formati di export e etichette dei template.">
              <Select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)}>
                {(Object.keys(ASSET_TYPE_LABEL) as AssetType[]).map((t) => (
                  <option key={t} value={t}>
                    {ASSET_TYPE_LABEL[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Prezzo per asset (€)" hint="Facoltativo." error={errors.price}>
              <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Es. 25" />
            </Field>
            <Field label="Slot" hint="Commissioni attive contemporanee. Vuoto = illimitati." error={errors.slots}>
              <Input inputMode="numeric" value={slots} onChange={(e) => setSlots(e.target.value)} placeholder="Illimitati" />
            </Field>
          </div>
          <Field label="Stato" hint="Solo i servizi Open vengono proposti per primi nelle nuove commissioni.">
            <Select value={status} onChange={(e) => setStatus(e.target.value as ServiceStatus)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {SERVICE_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Descrizione">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cosa include, tempi, note per il cliente…" />
          </Field>
        </section>

        <aside className="grid gap-6 content-start">
          <section className="card p-5 grid gap-3">
            <h3 className="text-lg font-semibold">Cover</h3>
            <ImageField
              file={cover.file}
              fileId={cover.removed ? undefined : service?.coverFileId}
              onFile={(f) => setCover({ file: f, removed: false })}
              onRemove={() => setCover({ removed: true })}
              hint="Formato 16:9 consigliato. Senza cover si usa il primo design collegato."
            />
          </section>

          <section className="card p-5 grid gap-3 bg-lavender-light/40">
            <Field
              label="Prefisso codici"
              error={errors.prefix ?? prefixErr ?? undefined}
              hint="2–6 lettere. I nuovi asset del servizio ricevono questo prefisso + un numero."
            >
              <Input
                value={prefix}
                maxLength={6}
                onChange={(e) => {
                  setPrefixTouched(true)
                  setPrefix(sanitizePrefix(e.target.value))
                }}
                placeholder="YSU"
                className="font-bold tracking-[0.2em] uppercase"
              />
            </Field>
            <div className="rounded-2xl bg-surface border border-line p-3 text-xs font-bold uppercase tracking-wider grid gap-1">
              <span className="text-ink-soft">
                Service prefix: <span className="text-deep-purple">{prefix || '—'}</span>
              </span>
              <span className="text-ink-soft">
                Next available code: <span className="text-deep-purple">{!prefixErr && peek ? peek : '—'}</span>
              </span>
            </div>
            <p className="text-xs text-ink-soft">
              {prefixChanged
                ? `Il prefisso passa da ${service!.prefix} a ${prefix || '…'}: vale solo per i nuovi asset, i codici già assegnati restano invariati.`
                : 'Puoi cambiare il prefisso in qualsiasi momento: i codici già assegnati non cambiano mai.'}
            </p>
          </section>
        </aside>
      </div>

      <LinkedDesigns
        linked={linked}
        byId={byId}
        items={items}
        member={member}
        services={allServices}
        linkedIds={linkedIds}
        codeOf={codeOf}
        nameCandidates={nameCandidates}
        sortable={sortable}
        error={errors.linked}
        onToggleExisting={toggleExisting}
        onRemove={removeEntry}
        onFiles={addFiles}
        onAddInline={(n) => {
          const key = uuid()
          setLinked((cur) => [...cur, { key, pending: { key, name: n, duplicates: [] } }])
        }}
        onRenamePending={(key, n) => patchPending(key, { name: n })}
        onKeep={(key) => patchPending(key, { keepAnyway: true })}
        onUseExisting={useExisting}
      />

      <div className="sticky bottom-24 md:bottom-4 z-20 card flex flex-wrap items-center gap-3 px-4 py-3">
        <p className="text-sm text-ink-soft flex-1 min-w-48">
          {linked.length} design collegati{pendings.length ? ` · ${pendings.length} nuovi (codice assegnato al salvataggio)` : ''}
        </p>
        <Button variant="ghost" onClick={() => navigate(`/catalog/services${categoryId ? `?category=${categoryId}` : ""}`)} disabled={busy}>
          Annulla
        </Button>
        <Button onClick={save} disabled={busy} icon={<Check className="size-4" />}>
          {busy ? 'Salvo…' : service ? 'Save Service' : 'Create Service'}
        </Button>
      </div>
    </div>
  )
}

/* ================= Linked designs ================= */

function LinkedDesigns({
  linked,
  byId,
  items,
  member,
  services,
  linkedIds,
  codeOf,
  nameCandidates,
  sortable,
  error,
  onToggleExisting,
  onRemove,
  onFiles,
  onAddInline,
  onRenamePending,
  onKeep,
  onUseExisting,
}: {
  linked: Entry[]
  byId: Map<string, CatalogItem>
  items: CatalogItem[]
  member: Map<string, Service[]>
  services: Service[]
  linkedIds: Set<string>
  codeOf: Map<string, string | undefined>
  nameCandidates: { id: string; name: string }[]
  sortable: ReturnType<typeof useSortable>
  error?: string
  onToggleExisting: (id: string) => void
  onRemove: (key: string) => void
  onFiles: (files: File[]) => void
  onAddInline: (name: string) => void
  onRenamePending: (key: string, name: string) => void
  onKeep: (key: string) => void
  onUseExisting: (key: string, item: CatalogItem) => void
}) {
  const [browse, setBrowse] = useState(false)
  const [inline, setInline] = useState(false)
  const [inlineName, setInlineName] = useState('')
  const [over, setOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <section
      className={`card p-5 sm:p-6 grid gap-4 transition-colors ${over ? 'ring-2 ring-deep-purple bg-lavender-light/40' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        setOver(false)
        onFiles(Array.from(e.dataTransfer.files))
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-56">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-deep-purple">Linked designs</p>
          <p className="text-sm text-ink-soft mt-1">
            Gli asset del servizio, nell’ordine mostrato al cliente e nel wizard. I nuovi design finiscono anche nel catalogo generale.
          </p>
        </div>
        <Button variant={browse ? 'primary' : 'secondary'} icon={<FolderSearch className="size-4" />} onClick={() => setBrowse((b) => !b)}>
          Browse catalog
        </Button>
        <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>
          Upload designs
        </Button>
        <Button variant={inline ? 'primary' : 'secondary'} icon={<Plus className="size-4" />} onClick={() => setInline((v) => !v)}>
          Add new asset inline
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            onFiles(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </div>

      {inline && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-2xl bg-canvas p-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!inlineName.trim()) return
            onAddInline(inlineName.trim())
            setInlineName('')
          }}
        >
          <Field label="Nome del nuovo asset" className="flex-1 min-w-48">
            <Input value={inlineName} onChange={(e) => setInlineName(e.target.value)} placeholder="Es. Eating" />
          </Field>
          <Button type="submit" disabled={!inlineName.trim()} icon={<Plus className="size-4" />}>
            Add
          </Button>
          <p className="basis-full text-xs text-ink-soft">Puoi aggiungere l’immagine dopo, dal catalogo. Per creare asset da immagini usa “Upload designs” o trascinale qui.</p>
        </form>
      )}

      {browse && <CatalogBrowser items={items} member={member} services={services} linkedIds={linkedIds} onToggle={onToggleExisting} />}

      {error && <p className="rounded-xl bg-rose/40 px-3 py-2 text-sm font-semibold text-rose-ink">{error}</p>}

      {linked.length === 0 ? (
        <div className="grid place-items-center gap-2 rounded-2xl border-2 border-dashed border-soft-purple/60 bg-canvas px-4 py-10 text-center">
          <Upload className="size-7 text-deep-purple" />
          <p className="text-sm font-semibold">Nessun design collegato</p>
          <p className="text-xs text-ink-soft max-w-md">Trascina qui le immagini (un asset per immagine, nome dal file), sfoglia il catalogo o aggiungi un asset inline.</p>
        </div>
      ) : (
        <ol ref={sortable.containerRef} className="grid gap-2">
          {linked.map((e, idx) => {
            const item = isPending(e) ? undefined : byId.get(e.existingId)
            return (
              <li
                key={e.key}
                ref={sortable.rowRef(e.key)}
                style={sortable.rowStyle(e.key)}
                className={`flex items-start gap-2 rounded-2xl border bg-surface p-2 ${sortable.draggingId === e.key ? 'border-deep-purple shadow-lg' : 'border-line'} ${
                  isPending(e) ? 'bg-lavender-light/30' : ''
                }`}
              >
                <DragHandle label={`Riordina ${isPending(e) ? e.pending.name : (item?.name ?? '')}`} active={sortable.draggingId === e.key} {...sortable.handleProps(e.key)} />
                <span className="w-6 pt-3.5 text-center text-xs font-bold text-ink-soft tabular-nums">{idx + 1}</span>
                {isPending(e) ? (
                  <PendingRow
                    p={e.pending}
                    code={codeOf.get(e.key)}
                    clash={nameClashes(e.pending.name, nameCandidates, e.key).length > 0}
                    onRename={(n) => onRenamePending(e.key, n)}
                    onRemove={() => onRemove(e.key)}
                    onUseExisting={(it) => onUseExisting(e.key, it)}
                    onKeep={() => onKeep(e.key)}
                    useLabel="Collega questo"
                  />
                ) : (
                  <div className="flex flex-1 min-w-0 items-center gap-3">
                    <Thumb fileId={item?.imageFileId} alt={item?.name} className="size-14" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold">
                        <span className="text-deep-purple">{item?.code ?? '?'}</span> {item?.name ?? 'Asset eliminato'}
                      </p>
                      <p className="text-xs text-ink-soft">
                        {item ? ASSET_TYPE_LABEL[item.assetType] : ''}
                        {item?.status === 'archived' && ' · archiviato'}
                        {item?.price !== undefined && ` · prezzo dedicato €${item.price}`}
                        {(member.get(e.existingId)?.length ?? 0) > 1 && ` · anche in ${(member.get(e.existingId)?.length ?? 1) - 1} altri servizi`}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Scollega ${item?.name ?? 'asset'}`}
                      title="Scollega dal servizio (l’asset resta nel catalogo)"
                      onClick={() => onRemove(e.key)}
                      className="grid place-items-center size-11 shrink-0 rounded-full text-ink-soft hover:bg-rose/50 hover:text-rose-ink"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

function CatalogBrowser({
  items,
  member,
  services,
  linkedIds,
  onToggle,
}: {
  items: CatalogItem[]
  member: Map<string, Service[]>
  services: Service[]
  linkedIds: Set<string>
  onToggle: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState<AssetType | 'all'>('all')
  const [svc, setSvc] = useState('all')
  const shown = useMemo(
    () => filterAssets(items, { query, assetType: type, service: svc, status: 'active' }, member),
    [items, query, type, svc, member],
  )
  return (
    <div className="rounded-2xl bg-canvas p-3 grid gap-3">
      <div className="flex flex-wrap gap-2">
        <SearchInput className="flex-1 min-w-48" value={query} onChange={setQuery} placeholder="Cerca per nome o codice…" />
        <Select className="w-36" value={type} onChange={(e) => setType(e.target.value as AssetType | 'all')} aria-label="Tipo">
          <option value="all">Tutti i tipi</option>
          <option value="emote">Emotes</option>
          <option value="badge">Badges</option>
        </Select>
        <Select className="w-48" value={svc} onChange={(e) => setSvc(e.target.value)} aria-label="Servizio">
          <option value="all">Tutti i servizi</option>
          <option value="none">Senza servizio</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-ink-soft p-3">Nessun asset attivo corrisponde ai filtri.</p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2 max-h-80 overflow-y-auto p-0.5">
          {shown.map((i) => {
            const on = linkedIds.has(i.id)
            return (
              <button
                type="button"
                key={i.id}
                aria-pressed={on}
                onClick={() => onToggle(i.id)}
                className={`relative rounded-xl p-1.5 text-left border-2 transition-colors ${on ? 'border-deep-purple bg-lavender-light' : 'border-transparent bg-surface hover:border-soft-purple'}`}
              >
                <Thumb fileId={i.imageFileId} alt={i.name} className="aspect-square w-full" />
                <span className="block text-[11px] font-bold text-deep-purple mt-1">{i.code}</span>
                <span className="block text-xs leading-tight">{i.name}</span>
                {on && (
                  <span className="absolute top-2 right-2 grid place-items-center size-6 rounded-full bg-deep-purple text-on-accent">
                    <Check className="size-3.5" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
      <p className="text-xs text-ink-soft">Tocca un design per collegarlo o scollegarlo.</p>
    </div>
  )
}

/** Re-evaluate "same image as another file in this list" after entries change. */
function relinkEntries(list: Entry[]): Entry[] {
  const fixed = new Map(relinkSameAs(list.filter(isPending).map((e) => e.pending)).map((p) => [p.key, p]))
  return list.map((e) => (isPending(e) && fixed.get(e.key) !== e.pending ? { key: e.key, pending: fixed.get(e.key)! } : e))
}

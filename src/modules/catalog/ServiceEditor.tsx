import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Check, FolderSearch, Layers, Plus, Upload, X } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { PREFIX_RE, peekAssetCode, validatePrefix } from '@/db/codes'
import { saveServiceWithDesigns } from './serviceSave'
import { planPrefixRecode, type RecodePlan } from '@/db/recode'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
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
  const { t, tp } = useT()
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
  const [recodePlan, setRecodePlan] = useState<RecodePlan | null>(null)
  const [confirmRecode, setConfirmRecode] = useState(false)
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

  /* ---------- prefix change on an existing service: preview the re-coding ---------- */
  const linkedIdsKey = linked.flatMap((e) => (isPending(e) ? [] : [e.existingId])).join(',')
  useEffect(() => {
    let alive = true
    if (!service || prefix === service.prefix || !PREFIX_RE.test(prefix)) {
      setRecodePlan(null)
      return
    }
    void planPrefixRecode(linkedIdsKey ? linkedIdsKey.split(',') : [], service.prefix, prefix).then((p) => alive && setRecodePlan(p))
    return () => {
      alive = false
    }
  }, [service, prefix, linkedIdsKey, items.length])

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const member = useMemo(() => membership(allServices, categories ?? []), [allServices, categories])
  const pendings = linked.filter(isPending)
  const nextPeek = recodePlan ? recodePlan.nextCode : peek
  const codes = previewCodes(nextPeek, prefix, pendings.length)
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
    if (dupes) toast(tp('catalog.editor.dupesToast', dupes), 'error')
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
  const save = async (confirmed = false) => {
    const errs: Record<string, string> = {}
    if (!name.trim()) errs.name = t('catalog.asset.nameRequired')
    if (!categoryId) errs.category = t('catalog.editor.pickCategory')
    if (!isPriceInput(price)) errs.price = t('catalog.editor.badPrice')
    if (Number.isNaN(parseSlots(slots))) errs.slots = t('catalog.editor.badSlots')
    const pErr = await validatePrefix(prefix, { serviceId: id })
    if (pErr) errs.prefix = pErr
    const blocked = pendings.find((e) => pendingBlocker(e.pending))
    if (blocked) errs.linked = `${blocked.pending.name || t('catalog.editor.newAssetName')}: ${pendingBlocker(blocked.pending)}`
    setErrors(errs)
    if (Object.keys(errs).length) {
      toast(t('catalog.editor.checkFields'), 'error')
      return
    }
    if (!confirmed && recodePlan?.collisions.length) {
      toast(t('data.codes.recodeClash', { codes: recodePlan.collisions.join(', ') }), 'error')
      return
    }
    if (!confirmed && recodePlan?.moves.length) {
      setConfirmRecode(true)
      return
    }
    setConfirmRecode(false)
    setBusy(true)
    try {
      const { created, recoded } = await saveServiceWithDesigns({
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
      toast(service ? (n ? tp('catalog.editor.updatedWithN', n) : t('catalog.editor.updated')) : n ? tp('catalog.editor.createdWithN', n) : t('catalog.editor.created'))
      if (recoded) toast(tp('catalog.editor.recodedN', recoded))
      navigate(`/catalog/services?category=${categoryId}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : t('catalog.asset.saveFailed'), 'error')
      setBusy(false)
    }
  }

  /* ---------- render ---------- */
  if (id && service === null)
    return (
      <EmptyState
        icon={Layers}
        title={t('catalog.editor.notFoundTitle')}
        description={t('catalog.editor.notFoundDescription')}
        action={
          <Link to="/catalog/services" className="font-semibold text-deep-purple underline">
            {t('catalog.editor.backToServices')}
          </Link>
        }
      />
    )
  if (!categories || (id && !service)) return <p className="text-sm text-ink-soft">{t('common.loading')}</p>

  const catOptions = categories.filter((c) => !c.archived || c.id === categoryId)
  const prefixChanged = !!service && prefix !== service.prefix

  return (
    <div className="grid gap-6 pb-24">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to={`/catalog/services${categoryId ? `?category=${categoryId}` : ''}`}
          className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-11 text-sm font-semibold text-ink-soft hover:bg-lavender-light hover:text-deep-purple"
        >
          <ArrowLeft className="size-4" /> {t('catalog.module.tabServices')}
        </Link>
        <h2 className="text-2xl sm:text-3xl font-semibold">{service ? t('catalog.editor.editService') : t('catalog.services.newService')}</h2>
        {service && <Tag tone="plain">{service.code}</Tag>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="card p-5 sm:p-6 grid gap-5 content-start">
          <Field label={t('catalog.editor.serviceName')} error={errors.name}>
            <Input value={name} onChange={(e) => changeName(e.target.value)} placeholder={t('catalog.editor.serviceNamePlaceholder')} autoFocus={!id} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('catalog.editor.category')} error={errors.category}>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {catOptions.map((c: ServiceCategory) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.archived ? ` (${t('catalog.services.categoryArchived')})` : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('catalog.editor.assetType')} hint={t('catalog.editor.assetTypeHint')}>
              <Select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)}>
                {(Object.keys(ASSET_TYPE_LABEL) as AssetType[]).map((ty) => (
                  <option key={ty} value={ty}>
                    {ASSET_TYPE_LABEL[ty]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('catalog.editor.pricePerAsset')} hint={t('catalog.editor.optional')} error={errors.price}>
              <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={t('catalog.editor.pricePlaceholder')} />
            </Field>
            <Field label={t('catalog.editor.slots')} hint={t('catalog.editor.slotsHint')} error={errors.slots}>
              <Input inputMode="numeric" value={slots} onChange={(e) => setSlots(e.target.value)} placeholder={t('catalog.editor.unlimited')} />
            </Field>
          </div>
          <Field label={t('catalog.page.status')} hint={t('catalog.editor.statusHint')}>
            <Select value={status} onChange={(e) => setStatus(e.target.value as ServiceStatus)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {SERVICE_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('catalog.asset.description')}>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('catalog.editor.descriptionPlaceholder')} />
          </Field>
        </section>

        <aside className="grid gap-6 content-start">
          <section className="card p-5 grid gap-3">
            <h3 className="text-lg font-semibold">{t('catalog.editor.cover')}</h3>
            <ImageField
              file={cover.file}
              fileId={cover.removed ? undefined : service?.coverFileId}
              onFile={(f) => setCover({ file: f, removed: false })}
              onRemove={() => setCover({ removed: true })}
              hint={t('catalog.editor.coverHint')}
            />
          </section>

          <section className="card p-5 grid gap-3 bg-lavender-light/40">
            <Field
              label={t('catalog.editor.prefixLabel')}
              error={errors.prefix ?? prefixErr ?? undefined}
              hint={t('catalog.editor.prefixHint')}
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
                {t('catalog.editor.servicePrefix')} <span className="text-deep-purple">{prefix || '—'}</span>
              </span>
              <span className="text-ink-soft">
                {t('catalog.editor.nextCode')} <span className="text-deep-purple">{!prefixErr && nextPeek ? nextPeek : '—'}</span>
              </span>
            </div>
            <p className="text-xs text-ink-soft">
              {prefixChanged
                ? recodePlan?.moves.length
                  ? tp('catalog.editor.prefixRecode', recodePlan.moves.length, { from: service!.prefix, to: prefix || '…' })
                  : t('catalog.editor.prefixChanged', { from: service!.prefix, to: prefix || '…' })
                : t('catalog.editor.prefixFree')}
            </p>
            {prefixChanged && recodePlan && recodePlan.moves.length > 0 && (
              <ul className="grid gap-1 text-xs font-mono" aria-label={t('catalog.editor.recodeListAria')}>
                {recodePlan.moves.slice(0, 6).map((m) => (
                  <li key={m.id} className={recodePlan.collisions.includes(m.to) ? 'text-rose-ink font-bold' : 'text-ink'}>
                    {m.from} → {m.to}
                  </li>
                ))}
                {recodePlan.moves.length > 6 && <li className="text-ink-soft">{t('catalog.editor.recodeMore', { n: recodePlan.moves.length - 6 })}</li>}
              </ul>
            )}
            {recodePlan && recodePlan.collisions.length > 0 && (
              <p className="text-xs font-semibold text-rose-ink" role="alert">
                {t('data.codes.recodeClash', { codes: recodePlan.collisions.join(', ') })}
              </p>
            )}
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
          {tp('catalog.editor.linkedCount', linked.length)}
          {pendings.length ? t('catalog.editor.linkedNew', { n: pendings.length }) : ''}
        </p>
        <Button variant="ghost" onClick={() => navigate(`/catalog/services${categoryId ? `?category=${categoryId}` : ""}`)} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button onClick={() => save()} disabled={busy} icon={<Check className="size-4" />}>
          {busy ? t('catalog.asset.saving') : service ? t('catalog.editor.saveService') : t('catalog.editor.createService')}
        </Button>
      </div>
      <ConfirmDialog
        open={confirmRecode}
        title={t('catalog.editor.recodeConfirmTitle')}
        confirmLabel={tp('catalog.editor.recodeConfirmAction', recodePlan?.moves.length ?? 0)}
        busy={busy}
        onConfirm={() => void save(true)}
        onCancel={() => setConfirmRecode(false)}
      >
        <p>{tp('catalog.editor.prefixRecode', recodePlan?.moves.length ?? 0, { from: service?.prefix ?? '', to: prefix })}</p>
        <p className="mt-2 text-sm text-ink-soft">{t('catalog.editor.recodeHistoryNote')}</p>
      </ConfirmDialog>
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
  const { t, tp } = useT()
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
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-deep-purple">{t('catalog.editor.linkedDesigns')}</p>
          <p className="text-sm text-ink-soft mt-1">
            {t('catalog.editor.linkedIntro')}
          </p>
        </div>
        <Button variant={browse ? 'primary' : 'secondary'} icon={<FolderSearch className="size-4" />} onClick={() => setBrowse((b) => !b)}>
          {t('catalog.editor.browse')}
        </Button>
        <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>
          {t('catalog.page.upload')}
        </Button>
        <Button variant={inline ? 'primary' : 'secondary'} icon={<Plus className="size-4" />} onClick={() => setInline((v) => !v)}>
          {t('catalog.editor.addInline')}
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
          <Field label={t('catalog.pendingRow.nameAria')} className="flex-1 min-w-48">
            <Input value={inlineName} onChange={(e) => setInlineName(e.target.value)} placeholder={t('catalog.asset.namePlaceholder')} />
          </Field>
          <Button type="submit" disabled={!inlineName.trim()} icon={<Plus className="size-4" />}>
            {t('catalog.editor.add')}
          </Button>
          <p className="basis-full text-xs text-ink-soft">{t('catalog.editor.inlineHint')}</p>
        </form>
      )}

      {browse && <CatalogBrowser items={items} member={member} services={services} linkedIds={linkedIds} onToggle={onToggleExisting} />}

      {error && <p className="rounded-xl bg-rose/40 px-3 py-2 text-sm font-semibold text-rose-ink">{error}</p>}

      {linked.length === 0 ? (
        <div className="grid place-items-center gap-2 rounded-2xl border-2 border-dashed border-soft-purple/60 bg-canvas px-4 py-10 text-center">
          <Upload className="size-7 text-deep-purple" />
          <p className="text-sm font-semibold">{t('catalog.editor.noneLinked')}</p>
          <p className="text-xs text-ink-soft max-w-md">{t('catalog.editor.noneLinkedHint')}</p>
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
                <DragHandle label={t('catalog.services.reorder', { name: isPending(e) ? e.pending.name : (item?.name ?? '') })} active={sortable.draggingId === e.key} {...sortable.handleProps(e.key)} />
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
                    useLabel={t('catalog.editor.linkThis')}
                  />
                ) : (
                  <div className="flex flex-1 min-w-0 items-center gap-3">
                    <Thumb fileId={item?.imageFileId} alt={item?.name} className="size-14" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold">
                        <span className="text-deep-purple">{item?.code ?? '?'}</span> {item?.name ?? t('catalog.editor.assetDeleted')}
                      </p>
                      <p className="text-xs text-ink-soft">
                        {item ? ASSET_TYPE_LABEL[item.assetType] : ''}
                        {item?.status === 'archived' && ` · ${t('catalog.pendingRow.archived')}`}
                        {item?.price !== undefined && ` · ${t('catalog.editor.dedicatedPrice', { price: item.price })}`}
                        {(member.get(e.existingId)?.length ?? 0) > 1 && ` · ${tp('catalog.editor.alsoIn', (member.get(e.existingId)?.length ?? 1) - 1)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={t('catalog.editor.unlinkAria', { name: item?.name ?? t('catalog.editor.assetLower') })}
                      title={t('catalog.editor.unlinkTitle')}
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
  const { t } = useT()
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
        <SearchInput className="flex-1 min-w-48" value={query} onChange={setQuery} placeholder={t('catalog.editor.searchPlaceholder')} />
        <Select className="w-36" value={type} onChange={(e) => setType(e.target.value as AssetType | 'all')} aria-label={t('catalog.page.type')}>
          <option value="all">{t('catalog.page.allTypes')}</option>
          <option value="emote">{t('catalog.page.emotes')}</option>
          <option value="badge">{t('catalog.page.badges')}</option>
        </Select>
        <Select className="w-48" value={svc} onChange={(e) => setSvc(e.target.value)} aria-label={t('catalog.page.service')}>
          <option value="all">{t('catalog.page.allServices')}</option>
          <option value="none">{t('catalog.page.noService')}</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-ink-soft p-3">{t('catalog.editor.noActiveMatch')}</p>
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
      <p className="text-xs text-ink-soft">{t('catalog.editor.tapToToggle')}</p>
    </div>
  )
}

/** Re-evaluate "same image as another file in this list" after entries change. */
function relinkEntries(list: Entry[]): Entry[] {
  const fixed = new Map(relinkSameAs(list.filter(isPending).map((e) => e.pending)).map((p) => [p.key, p]))
  return list.map((e) => (isPending(e) && fixed.get(e.key) !== e.pending ? { key: e.key, pending: fixed.get(e.key)! } : e))
}

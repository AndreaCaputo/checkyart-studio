import { useMemo, useRef, useState } from 'react'
import { Check, FolderSearch, Plus, Upload, X } from 'lucide-react'
import { useT } from '@/i18n'
import { ASSET_TYPE_LABEL, ASSET_TYPES, type AssetType, type CatalogItem, type Service } from '@/db/types'
import { Button } from '@/ui/Button'
import { Field, Input, SearchInput, Select } from '@/ui/Field'
import { Thumb } from '@/ui/misc'
import { filterAssets, nameClashes, relinkSameAs } from './assets'
import { ImageField } from './CoverField'
import { cleanFilename } from './naming'
import { DragHandle } from './parts'
import { PendingRow } from './PendingAssets'
import type { PendingAsset } from './uploads'
import type { useSortable } from './useSortable'

/** A design of the service being edited: already in the catalog, or an upload created on save. */
export type Entry = { key: string; existingId: string } | { key: string; pending: PendingAsset }
export const isPending = (e: Entry): e is { key: string; pending: PendingAsset } => 'pending' in e

/* ================= Linked designs ================= */

export function LinkedDesigns({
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
  /** Image + name together: a design is never added without its picture. */
  onAddInline: (name: string, file: File) => void
  onRenamePending: (key: string, name: string) => void
  onKeep: (key: string) => void
  onUseExisting: (key: string, item: CatalogItem) => void
}) {
  const { t, tp } = useT()
  const [browse, setBrowse] = useState(false)
  const [inline, setInline] = useState(false)
  const [inlineName, setInlineName] = useState('')
  const [inlineFile, setInlineFile] = useState<File>()
  const [over, setOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <section
      className={`grid gap-4 rounded-2xl transition-colors ${over ? 'ring-2 ring-deep-purple bg-lavender-light/40' : ''}`}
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
          className="flex flex-wrap items-start gap-4 rounded-2xl bg-canvas p-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!inlineName.trim() || !inlineFile) return
            onAddInline(inlineName.trim(), inlineFile)
            setInlineName('')
            setInlineFile(undefined)
          }}
        >
          <div className="w-60">
            <ImageField
              aspect="square"
              file={inlineFile}
              title={t('catalog.editor.inlineImage')}
              hint={t('catalog.editor.inlineImageHint')}
              onFile={(f) => {
                setInlineFile(f)
                setInlineName((n) => n || cleanFilename(f.name))
              }}
              onRemove={() => setInlineFile(undefined)}
            />
          </div>
          <div className="grid flex-1 min-w-56 gap-3">
            <Field label={t('catalog.pendingRow.nameAria')}>
              <Input value={inlineName} onChange={(e) => setInlineName(e.target.value)} placeholder={t('catalog.asset.namePlaceholder')} />
            </Field>
            <Button type="submit" className="justify-self-start" disabled={!inlineName.trim() || !inlineFile} icon={<Plus className="size-4" />}>
              {t('catalog.editor.add')}
            </Button>
            <p className="text-xs text-ink-soft">{t('catalog.editor.inlineHint')}</p>
          </div>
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

/** Searchable grid of the catalog; a tap adds or removes a design. */
export function CatalogBrowser({
  items,
  member,
  services,
  linkedIds,
  onToggle,
  hint,
}: {
  items: CatalogItem[]
  /** Replaces the "tap to link" line when picking for something else. */
  hint?: string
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
          {ASSET_TYPES.map((ty) => (
            <option key={ty} value={ty}>
              {ASSET_TYPE_LABEL[ty]}
            </option>
          ))}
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
      <p className="text-xs text-ink-soft">{hint ?? t('catalog.editor.tapToToggle')}</p>
    </div>
  )
}

/** Re-evaluate "same image as another file in this list" after entries change. */
export function relinkEntries(list: Entry[]): Entry[] {
  const fixed = new Map(relinkSameAs(list.filter(isPending).map((e) => e.pending)).map((p) => [p.key, p]))
  return list.map((e) => (isPending(e) && fixed.get(e.key) !== e.pending ? { key: e.key, pending: fixed.get(e.key)! } : e))
}

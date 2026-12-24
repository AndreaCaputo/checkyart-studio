import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileArchive, FolderSearch, Plus, Upload, X } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { uuid } from '@/db/records'
import type { CatalogItem, Service } from '@/db/types'
import { formatEUR } from '@/lib/pricing'
import { downloadBlob } from '@/lib/download'
import { buildPackageZip, packageZipName } from '@/lib/packageZip'
import { Button } from '@/ui/Button'
import { Checkbox, Input } from '@/ui/Field'
import { Tag, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { DoneButton, useOpenCard } from '@/ui/useOpenCard'
import { CatalogBrowser } from './LinkedDesigns'
import { AmountInput, EmptyHint, IconButton, RowActions, StepIntro, SummaryButton } from './optionParts'
import { BlobThumb } from './PendingAssets'
import type { PackageFileInput, PackageInput } from './serviceSave'

type PackagePatch = Partial<PackageInput> | ((p: PackageInput) => Partial<PackageInput>)

interface CatalogSource {
  items: CatalogItem[]
  member: Map<string, Service[]>
  services: Service[]
}

export const packageIncomplete = (p: PackageInput) => !p.name.trim() || !(Number.isFinite(p.price) && p.price >= 0)

/** Deliverables: groups of ready files, attached to a commission in one tap. */
export function PackagesStep({
  list,
  onChange,
  catalog,
  attempt,
}: {
  list: PackageInput[]
  onChange: (update: (p: PackageInput[]) => PackageInput[]) => void
  catalog: CatalogSource
  attempt: number
}) {
  const { t, tp } = useT()
  const { open, toggle, setOpen, cardRef } = useOpenCard()
  useEffect(() => {
    const bad = attempt ? list.find(packageIncomplete) : undefined
    if (bad) setOpen(bad.id)
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps
  const duplicate = (p: PackageInput) => onChange((cur) => [...cur, { ...p, id: uuid(), files: p.files.map((f) => ({ ...f, id: uuid() })) }])
  const remove = (p: PackageInput) => onChange((cur) => cur.filter((x) => x.id !== p.id))
  const add = () => {
    const id = uuid()
    onChange((cur) => [...cur, { id, name: '', description: '', price: 0, included: true, files: [] }])
    toggle(id)
  }
  const patch = (id: string, p: PackagePatch) => onChange((cur) => cur.map((x) => (x.id === id ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x)))
  return (
    <div className="grid gap-4">
      <StepIntro title="Deliverables">{t('catalog.svc.packagesIntro')}</StepIntro>
      {!list.length && <EmptyHint>{t('catalog.svc.packagesEmpty')}</EmptyHint>}
      {list.map((p) =>
        open === p.id ? (
          <div key={p.id} ref={cardRef(p.id)}>
            <PackageCard p={p} catalog={catalog} onPatch={(x) => patch(p.id, x)} onDuplicate={() => duplicate(p)} onDelete={() => remove(p)} onDone={() => toggle(null)} />
          </div>
        ) : (
          <div key={p.id} className="flex items-center gap-1 rounded-2xl border border-line pr-1">
            <SummaryButton onClick={() => toggle(p.id)} label={t('catalog.svc.editAria', { name: p.name || t('catalog.svc.unnamed') })}>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{p.name.trim() || t('catalog.svc.unnamed')}</span>
                <span className="block text-xs text-ink-soft">
                  {[p.description, tp('catalog.svc.files', p.files.length), p.included && t('catalog.svc.included')].filter(Boolean).join(' · ')}
                </span>
              </span>
              {packageIncomplete(p) ? <Tag tone="rose">{t('catalog.svc.incomplete')}</Tag> : <Tag tone={p.price === 0 ? 'mint' : 'peach'}>{p.price === 0 ? t('catalog.svc.free') : `+${formatEUR(p.price)}`}</Tag>}
            </SummaryButton>
            <RowActions name={p.name} onDuplicate={() => duplicate(p)} onDelete={() => remove(p)} />
          </div>
        ),
      )}
      <Button
        variant={list.length ? 'secondary' : 'primary'}
        className="justify-self-start"
        icon={<Plus className="size-4" />}
        onClick={add}
      >
        {t('catalog.svc.addPackage')}
      </Button>
    </div>
  )
}

function PackageCard({
  p,
  catalog,
  onPatch,
  onDuplicate,
  onDelete,
  onDone,
}: {
  p: PackageInput
  catalog: CatalogSource
  onPatch: (x: PackagePatch) => void
  onDuplicate: () => void
  onDelete: () => void
  onDone: () => void
}) {
  const { t, tp } = useT()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [browse, setBrowse] = useState(false)
  // Only designs with a picture can be handed over. The file is shared with the catalog, not copied.
  const withImage = useMemo(() => catalog.items.filter((i) => i.imageFileId), [catalog.items])
  const linkedIds = useMemo(
    () => new Set(withImage.filter((i) => p.files.some((f) => f.fileId === i.imageFileId)).map((i) => i.id)),
    [withImage, p.files],
  )
  const toggleAsset = async (id: string) => {
    const item = withImage.find((i) => i.id === id)
    if (!item) return
    if (linkedIds.has(id)) return onPatch((cur) => ({ files: cur.files.filter((f) => f.fileId !== item.imageFileId) }))
    const stored = await db.files.get(item.imageFileId!)
    if (!stored) return toast(t('catalog.svc.missingFiles', { files: item.name }), 'error')
    const ext = /\.\w+$/.exec(stored.name)?.[0] ?? `.${stored.mime.split('/')[1]?.replace('jpeg', 'jpg').replace('svg+xml', 'svg') || 'png'}`
    const name = `${item.code} ${item.name}`.replace(/[\\/:*?"<>|]/g, '-') + ext
    // Two quick taps: each one adds to the latest list, never to the one it was drawn with.
    onPatch((cur) => (cur.files.some((f) => f.fileId === stored.id) ? {} : { files: [...cur.files, { id: uuid(), name, fileId: stored.id }] }))
  }
  const add = (files: File[]) => files.length && onPatch({ files: [...p.files, ...files.map((file) => ({ id: uuid(), name: file.name, file }))] })
  const download = async () => {
    try {
      const { blob, missing } = await buildPackageZip([p])
      if (missing.length) toast(t('catalog.svc.missingFiles', { files: missing.join(', ') }), 'error')
      downloadBlob(blob, packageZipName(p.name))
    } catch {
      toast(t('catalog.svc.zipFailed'), 'error')
    }
  }
  return (
    <section
      className={`grid gap-3 rounded-2xl border p-3 sm:p-4 ${over ? 'border-deep-purple bg-lavender-light/40' : 'border-line'}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        add(Array.from(e.dataTransfer.files))
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Input autoFocus value={p.name} onChange={(e) => onPatch({ name: e.target.value })} placeholder={t('catalog.svc.packageName')} aria-label={t('catalog.svc.packageName')} className="!w-auto min-w-40 flex-1 font-semibold" />
        <AmountInput value={p.price} onChange={(price) => onPatch({ price })} suffix="€" label={t('catalog.svc.price')} className="w-28" />
        <Tag tone={p.price === 0 ? 'mint' : 'peach'}>{p.price === 0 ? t('catalog.svc.free') : t('catalog.svc.paid')}</Tag>
        <RowActions name={p.name} onDuplicate={onDuplicate} onDelete={onDelete} />
      </div>
      <Input value={p.description} onChange={(e) => onPatch({ description: e.target.value })} placeholder={t('catalog.svc.packageDescription')} aria-label={t('catalog.svc.packageDescription')} />
      <Checkbox label={t('catalog.svc.included')} description={t('catalog.svc.includedHint')} checked={p.included} onChange={(included) => onPatch({ included })} />
      {p.files.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-2">
          {p.files.map((f) => (
            <PackageFileCard key={f.id} f={f} onRemove={() => onPatch({ files: p.files.filter((x) => x.id !== f.id) })} />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => input.current?.click()}>
          {t('catalog.svc.addFiles')}
        </Button>
        <Button variant={browse ? 'primary' : 'secondary'} icon={<FolderSearch className="size-4" />} onClick={() => setBrowse((v) => !v)}>
          {t('catalog.editor.browse')}
        </Button>
        <Button variant="ghost" icon={<Download className="size-4" />} disabled={!p.files.length} onClick={() => void download()}>
          {t('catalog.svc.downloadZip')}
        </Button>
        <span className="text-xs text-ink-soft">{p.files.length ? tp('catalog.svc.files', p.files.length) : t('catalog.svc.dropFiles')}</span>
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          aria-label={t('catalog.svc.addFiles')}
          onChange={(e) => {
            add(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <span className="flex-1" />
        <DoneButton onClick={onDone} />
      </div>
      {browse && <CatalogBrowser {...catalog} items={withImage} linkedIds={linkedIds} onToggle={(id) => void toggleAsset(id)} />}
    </section>
  )
}

const isImage = (name: string) => /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(name)

function PackageFileCard({ f, onRemove }: { f: PackageFileInput; onRemove: () => void }) {
  const { t } = useT()
  return (
    <li className="flex items-center gap-2 rounded-xl bg-canvas p-1.5">
      {!isImage(f.name) ? (
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-lavender text-deep-purple">
          <FileArchive className="size-5" />
        </span>
      ) : f.file ? (
        <BlobThumb file={f.file} className="size-10" />
      ) : (
        <Thumb fileId={f.fileId} className="size-10" />
      )}
      <span className="min-w-0 flex-1 truncate text-xs font-medium" title={f.name}>
        {f.name}
      </span>
      <IconButton danger label={t('catalog.svc.deleteAria', { name: f.name })} onClick={onRemove}>
        <X className="size-4" />
      </IconButton>
    </li>
  )
}

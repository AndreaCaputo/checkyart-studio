import { useRef, useState } from 'react'
import { Download, FileArchive, Plus, Upload, X } from 'lucide-react'
import { useT } from '@/i18n'
import { uuid } from '@/db/records'
import { downloadBlob } from '@/lib/download'
import { buildPackageZip, packageZipName } from '@/lib/packageZip'
import { Button } from '@/ui/Button'
import { Checkbox, Input } from '@/ui/Field'
import { Tag, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { AmountInput, EmptyHint, IconButton, RowActions, StepIntro } from './optionParts'
import { BlobThumb } from './PendingAssets'
import type { PackageFileInput, PackageInput } from './serviceSave'

/** Deliverables: groups of ready files, attached to a commission in one tap. */
export function PackagesStep({ list, onChange }: { list: PackageInput[]; onChange: (update: (p: PackageInput[]) => PackageInput[]) => void }) {
  const { t } = useT()
  const patch = (id: string, p: Partial<PackageInput>) => onChange((cur) => cur.map((x) => (x.id === id ? { ...x, ...p } : x)))
  return (
    <div className="grid gap-4">
      <StepIntro title="Deliverables">{t('catalog.svc.packagesIntro')}</StepIntro>
      {!list.length && <EmptyHint>{t('catalog.svc.packagesEmpty')}</EmptyHint>}
      {list.map((p) => (
        <PackageCard
          key={p.id}
          p={p}
          onPatch={(x) => patch(p.id, x)}
          onDuplicate={() => onChange((cur) => [...cur, { ...p, id: uuid(), files: p.files.map((f) => ({ ...f, id: uuid() })) }])}
          onDelete={() => onChange((cur) => cur.filter((x) => x.id !== p.id))}
        />
      ))}
      <Button
        variant={list.length ? 'secondary' : 'primary'}
        className="justify-self-start"
        icon={<Plus className="size-4" />}
        onClick={() => onChange((cur) => [...cur, { id: uuid(), name: '', description: '', price: 0, included: true, files: [] }])}
      >
        {t('catalog.svc.addPackage')}
      </Button>
    </div>
  )
}

function PackageCard({ p, onPatch, onDuplicate, onDelete }: { p: PackageInput; onPatch: (x: Partial<PackageInput>) => void; onDuplicate: () => void; onDelete: () => void }) {
  const { t, tp } = useT()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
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
        <Input value={p.name} onChange={(e) => onPatch({ name: e.target.value })} placeholder={t('catalog.svc.packageName')} aria-label={t('catalog.svc.packageName')} className="!w-auto min-w-40 flex-1 font-semibold" />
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
      </div>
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

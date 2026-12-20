import { AlertTriangle, Copy, Link2, Trash2 } from 'lucide-react'
import { useT } from '@/i18n'
import type { CatalogItem } from '@/db/types'
import { Input } from '@/ui/Field'
import { Thumb } from '@/ui/misc'
import { useBlobUrl } from '@/ui/useFileUrl'
import type { PendingAsset } from './uploads'

/** Preview of a not-yet-saved image (object URL revoked automatically). */
export function BlobThumb({ file, className = 'size-14' }: { file?: Blob; className?: string }) {
  const url = useBlobUrl(file)
  return (
    <span className={`block overflow-hidden rounded-xl bg-lavender-light shrink-0 ${className}`}>
      {url ? (
        <img src={url} alt="" className="size-full object-contain" draggable={false} />
      ) : (
        <span className="grid place-items-center size-full text-soft-purple text-lg">✦</span>
      )}
    </span>
  )
}

/** Warning box for an image that already exists in the catalog. */
export function DuplicateNotice({
  duplicates,
  onUse,
  onKeep,
  kept,
  useLabel,
}: {
  duplicates: CatalogItem[]
  onUse?: (item: CatalogItem) => void
  onKeep?: () => void
  kept?: boolean
  useLabel?: string
}) {
  const { t } = useT()
  if (!duplicates.length) return null
  return (
    <div className="rounded-2xl border border-butter bg-butter/40 p-3 text-sm grid gap-2">
      <p className="flex items-start gap-2 font-semibold text-butter-ink">
        <AlertTriangle className="size-4 mt-0.5 shrink-0" />
        {kept ? t('catalog.pendingRow.willDuplicate') : t('catalog.pendingRow.alreadyInCatalog')}
      </p>
      {duplicates.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center gap-2.5 rounded-xl bg-surface/80 p-1.5">
          <Thumb fileId={d.imageFileId} className="size-10" />
          <span className="flex-1 min-w-32">
            <b className="text-deep-purple">{d.code}</b> {d.name}
            {d.status === 'archived' && <span className="text-ink-soft"> · {t('catalog.pendingRow.archived')}</span>}
          </span>
          {onUse && (
            <button
              type="button"
              onClick={() => onUse(d)}
              className="inline-flex items-center gap-1.5 rounded-full bg-deep-purple text-on-accent px-3.5 min-h-10 text-xs font-semibold hover:bg-deep-purple-dark"
            >
              <Link2 className="size-3.5" />
              {useLabel ?? t('catalog.pendingRow.useThis')}
            </button>
          )}
        </div>
      ))}
      {onKeep && !kept && (
        <button type="button" onClick={onKeep} className="justify-self-start inline-flex items-center gap-1.5 min-h-10 text-xs font-semibold text-butter-ink underline">
          <Copy className="size-3.5" /> {t('catalog.pendingRow.createAnyway')}
        </button>
      )}
    </div>
  )
}

/** Editable list of new designs waiting to be created on save. */
export function PendingRow({
  p,
  code,
  clash,
  onRename,
  onRemove,
  onUseExisting,
  onKeep,
  useLabel,
}: {
  p: PendingAsset
  code?: string
  clash?: boolean
  onRename: (name: string) => void
  onRemove: () => void
  onUseExisting: (item: CatalogItem) => void
  onKeep: () => void
  useLabel?: string
}) {
  const { t } = useT()
  return (
    <div className="grid gap-2 flex-1 min-w-0">
      <div className="flex items-center gap-3">
        <BlobThumb file={p.file} />
        <div className="flex-1 min-w-0 grid gap-1">
          <Input value={p.name} onChange={(e) => onRename(e.target.value)} aria-label={t('catalog.pendingRow.nameAria')} placeholder={t('catalog.pendingRow.namePlaceholder')} />
          <p className="text-xs text-ink-soft">
            {t('catalog.pendingRow.new')}
            {code ? (
              <>
                {' '}· {t('catalog.pendingRow.expectedCode')} <b className="text-deep-purple">{code}</b>
              </>
            ) : null}
            {p.file && <span className="opacity-70"> · {t('catalog.pendingRow.file', { name: p.file.name })}</span>}
          </p>
        </div>
        <button
          type="button"
          aria-label={t('catalog.pendingRow.removeAria', { name: p.name })}
          onClick={onRemove}
          className="grid place-items-center size-11 shrink-0 rounded-full text-ink-soft hover:bg-rose/50 hover:text-rose-ink"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      {p.sameAs && (
        <p className="flex items-center gap-2 rounded-xl bg-rose/40 px-3 py-2 text-xs font-semibold text-rose-ink">
          <AlertTriangle className="size-4" /> {t('catalog.pendingRow.sameImage')}
        </p>
      )}
      {!p.sameAs && (
        <DuplicateNotice duplicates={p.duplicates} kept={p.keepAnyway} onUse={onUseExisting} onKeep={onKeep} useLabel={useLabel} />
      )}
      {clash && (
        <p className="flex items-center gap-2 text-xs font-semibold text-peach-ink">
          <AlertTriangle className="size-4" /> {t('catalog.pendingRow.nameClash')}
        </p>
      )}
    </div>
  )
}

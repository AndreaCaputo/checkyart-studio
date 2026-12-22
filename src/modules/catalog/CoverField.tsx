import { useRef, useState } from 'react'
import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react'
import { useT } from '@/i18n'
import { useBlobUrl, useFileUrl } from '@/ui/useFileUrl'

/**
 * 16:9 image field with drag & drop, Replace and Remove. Holds the File in the
 * parent's state: nothing is stored until the parent saves.
 */
export function ImageField({
  file,
  fileId,
  onFile,
  onRemove,
  aspect = 'video',
  title,
  hint,
}: {
  file?: File
  /** Currently stored image (shown when no new file is picked). */
  fileId?: string
  onFile: (f: File) => void
  onRemove: () => void
  aspect?: 'video' | 'square'
  title?: string
  hint?: string
}) {
  const { t } = useT()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const blobUrl = useBlobUrl(file)
  const storedUrl = useFileUrl(file ? undefined : fileId)
  const url = blobUrl ?? storedUrl
  const pick = () => input.current?.click()
  const take = (list: FileList | null) => {
    const f = Array.from(list ?? []).find((x) => x.type.startsWith('image/'))
    if (f) onFile(f)
  }

  return (
    <div className="grid gap-2">
      <div
        role={url ? undefined : 'button'}
        tabIndex={url ? undefined : 0}
        onClick={url ? undefined : pick}
        onKeyDown={(e) => !url && (e.key === 'Enter' || e.key === ' ') && pick()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          take(e.dataTransfer.files)
        }}
        className={`relative w-full overflow-hidden rounded-2xl border-2 transition-colors ${aspect === 'video' ? 'aspect-video' : 'aspect-square'} ${
          over ? 'border-deep-purple bg-lavender-light' : url ? 'border-transparent bg-lavender-light' : 'border-dashed border-soft-purple/70 bg-canvas hover:bg-lavender-light/60 cursor-pointer'
        }`}
      >
        {url ? (
          <img src={url} alt="" className={`size-full ${aspect === 'video' ? 'object-cover' : 'object-contain p-3'}`} draggable={false} />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <span className="grid place-items-center size-14 rounded-2xl bg-surface text-deep-purple shadow-sm">
              <ImagePlus className="size-7" />
            </span>
            <p className="text-sm font-semibold">{title ?? t('catalog.cover.title')}</p>
            <p className="text-xs text-ink-soft max-w-64">{hint ?? t('catalog.cover.hint')}</p>
          </div>
        )}
        {over && url && <div className="absolute inset-0 grid place-items-center bg-lavender/70 text-sm font-semibold text-deep-purple">{t('catalog.cover.dropToReplace')}</div>}
      </div>
      {url && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={pick} className="inline-flex items-center gap-1.5 rounded-full bg-lavender-light px-4 min-h-11 text-sm font-semibold text-deep-purple hover:bg-lavender">
            <RefreshCw className="size-4" /> {t('catalog.cover.replace')}
          </button>
          <button type="button" onClick={onRemove} className="inline-flex items-center gap-1.5 rounded-full px-4 min-h-11 text-sm font-semibold text-ink-soft hover:bg-rose/50 hover:text-rose-ink">
            <Trash2 className="size-4" /> {t('catalog.cover.remove')}
          </button>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          take(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}

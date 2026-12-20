import { useRef, useState, type ReactNode } from 'react'
import { ImagePlus } from 'lucide-react'
import { useT } from '@/i18n'

/**
 * File picker + drag & drop for images. Calls onFiles with the accepted files
 * (filtered by `accept` mime prefix). Does not store anything itself.
 */
export function ImageDropzone({
  onFiles,
  multiple = false,
  accept = 'image/*',
  label,
  hint,
  compact = false,
  children,
}: {
  onFiles: (files: File[]) => void
  multiple?: boolean
  accept?: string
  label?: string
  hint?: string
  compact?: boolean
  children?: ReactNode
}) {
  const { t } = useT()
  const hintText = hint ?? t('app.ui.dropzone.hint')
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  const accepts = (f: File) =>
    accept.split(',').some((a) => {
      const t = a.trim()
      if (t.endsWith('/*')) return f.type.startsWith(t.slice(0, -1))
      if (t.startsWith('.')) return f.name.toLowerCase().endsWith(t.toLowerCase())
      return f.type === t
    })

  const handle = (list: FileList | null) => {
    if (!list) return
    const files = Array.from(list).filter(accepts)
    if (files.length) onFiles(multiple ? files : files.slice(0, 1))
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        handle(e.dataTransfer.files)
      }}
      className={`grid place-items-center text-center rounded-2xl border-2 border-dashed cursor-pointer transition-colors ${
        compact ? 'p-4' : 'p-8'
      } ${over ? 'border-deep-purple bg-lavender-light' : 'border-soft-purple/60 bg-canvas hover:bg-lavender-light/60'}`}
    >
      {children ?? (
        <div className="flex flex-col items-center gap-2">
          <ImagePlus className="size-7 text-deep-purple" />
          <p className="text-sm font-semibold">{label ?? t('app.ui.dropzone.label')}</p>
          {hintText && <p className="text-xs text-ink-soft">{hintText}</p>}
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          handle(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}

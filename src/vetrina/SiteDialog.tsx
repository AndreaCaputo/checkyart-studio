import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { SiteText } from './text'

/** A window over the page; Esc, the X and a tap outside close it. */
export function SiteDialog({ title, wide, t, onClose, onKey, children }: { title: string; wide?: boolean; t: SiteText['t']; onClose: () => void; onKey?: (key: string) => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => onKey?.(e.key)}
      className={`card m-auto max-h-[calc(100dvh-1.5rem)] overflow-y-auto p-0 text-ink backdrop:bg-scrim/60 ${wide ? 'w-[min(64rem,calc(100vw-1.5rem))]' : 'w-[min(40rem,calc(100vw-1.5rem))]'}`}
    >
      <div className="grid grid-cols-1 gap-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="min-w-0 wrap-anywhere text-2xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t('site.close')} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-lavender-light">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

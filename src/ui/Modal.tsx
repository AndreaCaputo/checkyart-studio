import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useT } from '@/i18n'

/** General modal built on <dialog>. Footer is optional (put action buttons there). */
export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const { t } = useT()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const width = { sm: '28rem', md: '36rem', lg: '48rem', xl: '64rem' }[size]
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      style={{ width: `min(${width}, calc(100vw - 1.5rem))` }}
      className="card m-auto p-0 max-h-[calc(100dvh-2rem)] backdrop:bg-scrim/30 backdrop:backdrop-blur-sm"
    >
      {open && (
        <div className="flex flex-col max-h-[calc(100dvh-2rem)]">
          <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-4 border-b border-line">
            <h2 className="text-xl font-semibold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="grid place-items-center size-9 rounded-full text-ink-soft hover:bg-lavender-light hover:text-ink"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="px-6 py-5 overflow-y-auto">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 px-6 py-4 border-t border-line bg-canvas/60">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}

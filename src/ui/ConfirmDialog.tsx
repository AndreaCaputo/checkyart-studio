import { useEffect, useRef, type ReactNode } from 'react'
import { useT } from '@/i18n'
import { Button } from './Button'

/** Accessible modal confirm built on <dialog>. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t } = useT()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onCancel()
      }}
      className="card m-auto w-[min(32rem,calc(100vw-2rem))] p-0 backdrop:bg-scrim/30 backdrop:backdrop-blur-sm"
    >
      <div className="p-6">
        <h2 className="text-xl font-semibold mb-3">{title}</h2>
        <div className="text-sm text-ink-soft space-y-2">{children}</div>
      </div>
      <div className="flex justify-end gap-2 px-6 pb-6">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          {cancelLabel ?? t('common.cancel')}
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
          {busy ? t('app.ui.wait') : (confirmLabel ?? t('common.confirm'))}
        </Button>
      </div>
    </dialog>
  )
}

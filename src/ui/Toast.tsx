import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertTriangle, X } from 'lucide-react'
import { useT } from '@/i18n'

type ToastKind = 'success' | 'error'
interface ToastItem {
  id: number
  kind: ToastKind
  message: string
}

const ToastContext = createContext<(message: string, kind?: ToastKind) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t: tr } = useT()
  const [items, setItems] = useState<ToastItem[]>([])
  const dismiss = (id: number) => setItems((xs) => xs.filter((t) => t.id !== id))
  const push = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random()
    setItems((xs) => [...xs, { id, kind, message }])
    setTimeout(() => dismiss(id), kind === 'error' ? 8000 : 4000)
  }, [])

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="fixed z-50 bottom-24 md:bottom-6 right-4 left-4 md:left-auto flex flex-col gap-2 md:w-96" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`card flex items-start gap-3 p-4 text-sm ${t.kind === 'error' ? 'border-rose' : 'border-mint'}`}
          >
            {t.kind === 'error' ? (
              <AlertTriangle className="size-5 text-rose-ink shrink-0" />
            ) : (
              <CheckCircle2 className="size-5 text-mint-ink shrink-0" />
            )}
            <p className="flex-1">{t.message}</p>
            <button onClick={() => dismiss(t.id)} aria-label={tr('common.close')} className="text-ink-soft hover:text-ink">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)

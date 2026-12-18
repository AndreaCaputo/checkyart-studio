import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/ui/Button'

/**
 * Service worker updates wait for the artist's OK, so an update never reloads
 * the page in the middle of slicing or filling a commission.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true })

  if (!needRefresh) return null
  return (
    <div className="fixed z-50 top-20 right-4 left-4 md:left-auto md:w-96 card p-4 flex items-center gap-3" role="status">
      <RefreshCw className="size-5 text-deep-purple shrink-0" />
      <p className="flex-1 text-sm">
        <strong>Nuova versione disponibile.</strong> Salva il lavoro in corso, poi ricarica.
      </p>
      <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
        Dopo
      </Button>
      <Button size="sm" onClick={() => updateServiceWorker(true)}>
        Ricarica
      </Button>
    </div>
  )
}

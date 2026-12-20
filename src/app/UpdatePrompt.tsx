import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw } from 'lucide-react'
import { useT } from '@/i18n'
import { Button } from '@/ui/Button'

/** How often an open app asks the server for a new version. */
const CHECK_EVERY_MS = 30 * 60 * 1000

/**
 * Service worker updates wait for the artist's OK, so an update never reloads
 * the page in the middle of slicing or filling a commission.
 *
 * New versions are looked for at launch, every 30 minutes, and whenever the app
 * comes back to the foreground — on iOS a Home Screen web app is usually resumed,
 * not reloaded, so the foreground check is what makes updates show up there.
 */
export function UpdatePrompt() {
  const { t } = useT()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine === false) return
        registration.update().catch(() => {})
      }
      setInterval(check, CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
      window.addEventListener('online', check)
    },
  })

  if (!needRefresh) return null
  return (
    <div className="fixed z-50 top-20 right-4 left-4 md:left-auto md:w-96 card p-4 flex items-center gap-3" role="status">
      <RefreshCw className="size-5 text-deep-purple shrink-0" />
      <p className="flex-1 text-sm">
        <strong>{t('app.prompt.title')}</strong> {t('app.prompt.body')}
      </p>
      <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
        {t('app.prompt.later')}
      </Button>
      <Button size="sm" onClick={() => updateServiceWorker(true)}>
        {t('app.prompt.reload')}
      </Button>
    </div>
  )
}

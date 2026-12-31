import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/ui/Button'
import type { SiteText } from './text'
import { onlineVersion, versionOf } from './version'

/** How often an open page looks for news. */
const CHECK_EVERY_MS = 10 * 60 * 1000

/**
 * Tells a visitor who left the page open that the artist published something new.
 * It never reloads by itself. It also looks when the page comes back to the foreground,
 * because phones resume a page instead of loading it again.
 */
export function UpdateNotice({ updatedAt, t }: { updatedAt: string; t: SiteText['t'] }) {
  const [online, setOnline] = useState<string>()
  const [seen, setSeen] = useState(() => versionOf(updatedAt, document.head.innerHTML))
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      const found = await onlineVersion()
      if (found) setOnline(found)
    }
    const timer = setInterval(check, CHECK_EVERY_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    window.addEventListener('online', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
      window.removeEventListener('online', check)
    }
  }, [])
  return (
    <div role="status" className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 sm:left-auto sm:w-104">
      {online && online !== seen && (
        <div className="card flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
          <RefreshCw className="size-5 shrink-0 text-deep-purple" aria-hidden />
          <p className="min-w-40 flex-1 text-sm">
            <strong>{t('site.update.title')}</strong> {t('site.update.body')}
          </p>
          <div className="ml-auto flex gap-1">
            <Button variant="ghost" onClick={() => setSeen(online)}>{t('site.update.later')}</Button>
            <Button onClick={() => location.reload()}>{t('site.update.reload')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, X } from 'lucide-react'
import { useT } from '@/i18n'
import { markVersionSeen, pendingUpdateNotice } from './whatsNew'

/** One-time notice after an update, linking to the "Novità" page. */
export function UpdateNotice() {
  const { t } = useT()
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void pendingUpdateNotice().then((v) => alive && setVersion(v))
    return () => {
      alive = false
    }
  }, [])
  if (!version) return null
  const dismiss = () => {
    setVersion(null)
    void markVersionSeen()
  }
  return (
    <div role="status" className="mb-6 flex items-center gap-3 rounded-2xl bg-lavender-light border border-lavender px-4 py-3">
      <Sparkles className="size-5 shrink-0 text-deep-purple" aria-hidden />
      <p className="flex-1 text-sm">
        <strong>{t('app.update.notice', { version })}</strong>{' '}
        <Link to="/novita" className="font-semibold text-deep-purple underline">
          {t('app.update.discover')}
        </Link>
      </p>
      <button type="button" onClick={dismiss} aria-label={t('app.update.dismissAria')} className="grid place-items-center size-11 rounded-full hover:bg-lavender">
        <X className="size-4" />
      </button>
    </div>
  )
}

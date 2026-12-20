import { useCallback, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronDown } from 'lucide-react'
import { useT } from '@/i18n'
import { getArtistProfile, setStudioStatus } from '@/db/settings'
import { STUDIO_STATUSES, STUDIO_STATUS_LABEL, type StudioStatus } from '@/db/types'
import { useToast } from '@/ui/Toast'
import { useDismiss } from './useDismiss'

const TONE: Record<StudioStatus, { dot: string; pill: string }> = {
  open: { dot: 'bg-mint-ink', pill: 'bg-mint text-mint-ink' },
  waitlist: { dot: 'bg-butter-ink', pill: 'bg-butter text-butter-ink' },
  closed: { dot: 'bg-rose-ink', pill: 'bg-rose text-rose-ink' },
}

/** Studio availability pill + dropdown. Display/state only: services are not touched. */
export function StudioStatusMenu() {
  const { t } = useT()
  const status = useLiveQuery(() => getArtistProfile().then((p) => p.studioStatus), []) ?? 'open'
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)
  const toast = useToast()

  async function choose(s: StudioStatus) {
    setOpen(false)
    if (s === status) return
    try {
      await setStudioStatus(s)
    } catch (e) {
      toast(t('app.status.saveError', { message: (e as Error).message }), 'error')
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('app.status.aria', { status: STUDIO_STATUS_LABEL[status] })}
        className={`inline-flex items-center gap-1.5 rounded-full min-h-11 pl-3 pr-2.5 text-sm font-semibold transition-colors ${TONE[status].pill}`}
      >
        <span className={`size-2 rounded-full ${TONE[status].dot}`} aria-hidden />
        <span>{STUDIO_STATUS_LABEL[status]}</span>
        <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div role="menu" aria-label={t('app.status.title')} className="card absolute right-0 top-full mt-2 w-64 p-2 z-40">
          <p className="px-3 pt-1 pb-2 text-xs font-bold uppercase tracking-wider text-ink-soft">{t('app.status.title')}</p>
          {STUDIO_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="menuitemradio"
              aria-checked={s === status}
              onClick={() => choose(s)}
              className="flex w-full items-center gap-3 rounded-xl min-h-11 px-3 text-sm font-semibold text-ink hover:bg-lavender-light"
            >
              <span className={`size-2.5 rounded-full ${TONE[s].dot}`} aria-hidden />
              <span className="flex-1 text-left">{STUDIO_STATUS_LABEL[s]}</span>
              {s === status && <Check className="size-4 text-deep-purple" aria-hidden />}
            </button>
          ))}
          <p className="px-3 pt-2 pb-1 text-xs text-ink-soft border-t border-line mt-1">
            {t('app.status.hint')}
          </p>
        </div>
      )}
    </div>
  )
}

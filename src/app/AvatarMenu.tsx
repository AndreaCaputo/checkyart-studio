import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Palette, Settings, Sparkles, Store } from 'lucide-react'
import { useT } from '@/i18n'
import { getArtistProfile } from '@/db/settings'
import { APP_VERSION } from '@/db/backup'
import { useFileUrl } from '@/ui/useFileUrl'
import { useDismiss } from './useDismiss'

export function initials(name: string | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 'C'
  const letters = words.length === 1 ? [...words[0]].slice(0, 2) : [[...words[0]][0], [...words[words.length - 1]][0]]
  return letters.join('').toUpperCase()
}

export function AvatarMenu() {
  const { t } = useT()
  const profile = useLiveQuery(() => getArtistProfile(), [])
  const name = profile?.name
  const photo = useFileUrl(profile?.avatarFileId)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('app.avatar.menuAria')}
        className="grid place-items-center size-11 overflow-hidden rounded-full bg-deep-purple text-on-accent text-sm font-bold ring-2 ring-surface hover:bg-deep-purple-dark transition-colors"
      >
        {photo ? <img src={photo} alt="" className="size-full bg-lavender-light object-cover" /> : initials(name)}
      </button>
      {open && (
        <div role="menu" aria-label={t('app.avatar.profile')} className="card absolute right-0 top-full mt-2 w-60 p-2 z-40">
          <p className="px-3 pt-1 pb-2 text-sm font-semibold text-ink truncate">{name?.trim() || 'Checkyart'}</p>
          <Link
            to="/portfolio"
            role="menuitem"
            onClick={close}
            className="md:hidden flex items-center gap-3 rounded-xl min-h-11 px-3 text-sm font-semibold text-ink hover:bg-lavender-light"
          >
            <Palette className="size-4 text-ink-soft" aria-hidden />
            {t('app.nav.portfolio')}
          </Link>
          <Link
            to="/showcase"
            role="menuitem"
            onClick={close}
            className="md:hidden flex items-center gap-3 rounded-xl min-h-11 px-3 text-sm font-semibold text-ink hover:bg-lavender-light"
          >
            <Store className="size-4 text-ink-soft" aria-hidden />
            {t('app.nav.showcase')}
          </Link>
          <Link
            to="/settings"
            role="menuitem"
            onClick={close}
            className="flex items-center gap-3 rounded-xl min-h-11 px-3 text-sm font-semibold text-ink hover:bg-lavender-light"
          >
            <Settings className="size-4 text-ink-soft" aria-hidden />
            {t('app.avatar.settings')}
          </Link>
          <Link
            to="/novita"
            role="menuitem"
            onClick={close}
            className="flex items-center gap-3 rounded-xl min-h-11 px-3 text-sm font-semibold text-ink hover:bg-lavender-light"
          >
            <Sparkles className="size-4 text-ink-soft" aria-hidden />
            {t('app.avatar.whatsNew')}
            <span className="ml-auto text-xs font-medium text-ink-soft">v{APP_VERSION}</span>
          </Link>
        </div>
      )}
    </div>
  )
}

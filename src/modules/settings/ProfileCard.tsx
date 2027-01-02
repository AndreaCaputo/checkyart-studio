import { useLiveQuery } from 'dexie-react-hooks'
import { Clock, Pencil } from 'lucide-react'
import { initials } from '@/app/AvatarMenu'
import { getArtistProfile } from '@/db/settings'
import { STUDIO_STATUS_LABEL, type ArtistProfile, type StudioStatus } from '@/db/types'
import { useT } from '@/i18n'
import { formatClock } from '@/lib/time'
import { useNow } from '@/lib/useNow'
import { Button } from '@/ui/Button'
import { Tag } from '@/ui/misc'
import { useFileUrl } from '@/ui/useFileUrl'

const STATUS_TONE: Record<StudioStatus, 'mint' | 'butter' | 'rose'> = { open: 'mint', waitlist: 'butter', closed: 'rose' }

/** Live preview of the artist profile; from the other tabs it leads to the form. */
export function ProfileCard({ profile, onEdit }: { profile: ArtistProfile; onEdit?: () => void }) {
  const { t } = useT()
  useNow()
  // Status, photo and banner are saved on their own: always the stored ones, never the draft.
  const stored = useLiveQuery(() => getArtistProfile(), [])
  const status = stored?.studioStatus ?? profile.studioStatus
  const avatar = useFileUrl(stored?.avatarFileId)
  const banner = useFileUrl(stored?.bannerFileId)
  const links = profile.links.filter((l) => l.label.trim() || l.url.trim())
  return (
    <div className="card overflow-clip">
      <div className="h-16 bg-lavender">
        {banner && <img src={banner} alt="" className="size-full object-cover" style={{ objectPosition: `50% ${stored?.bannerY ?? 50}%` }} />}
      </div>
      <div className="grid justify-items-start gap-3 px-5 pb-5">
        <span className="-mt-8 relative grid size-16 place-items-center overflow-hidden rounded-full bg-deep-purple text-xl font-bold text-on-accent ring-4 ring-surface" aria-hidden>
          {avatar ? <img src={avatar} alt="" className="size-full bg-lavender-light object-cover" /> : initials(profile.name)}
        </span>
        <div className="grid w-full min-w-0 gap-1.5">
          <p className="break-words font-display text-xl font-semibold leading-tight">{profile.name.trim() || '—'}</p>
          <p className="flex items-center gap-1.5 text-sm text-ink-soft">
            <Clock className="size-3.5 shrink-0" aria-hidden />
            <span className="tabular-nums">{formatClock(profile.timezone)}</span>
            <span className="truncate">{profile.timezone.split('/').pop()?.replace(/_/g, ' ')}</span>
          </p>
        </div>
        <Tag tone={STATUS_TONE[status]}>{STUDIO_STATUS_LABEL[status]}</Tag>
        {profile.bio.trim() && <p className="line-clamp-4 whitespace-pre-line break-words text-sm text-ink-soft">{profile.bio}</p>}
        {links.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {links.map((l, i) => (
              <li key={i}>
                <Tag>{l.label.trim() || l.url}</Tag>
              </li>
            ))}
          </ul>
        )}
        {onEdit && (
          <Button variant="secondary" className="w-full" icon={<Pencil className="size-4" />} onClick={onEdit}>
            {t('settings.profile.edit')}
          </Button>
        )}
      </div>
    </div>
  )
}

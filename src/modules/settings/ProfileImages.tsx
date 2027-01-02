import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ImagePlus, Trash2 } from 'lucide-react'
import { initials } from '@/app/AvatarMenu'
import { setProfileImage, type ProfileImage } from '@/db/repos'
import { getArtistProfile, patchArtistProfile } from '@/db/settings'
import type { ArtistProfile } from '@/db/types'
import { useT } from '@/i18n'
import { PortfolioImageError, prepareProfileImage } from '@/lib/portfolioImage'
import { COPY_SIDE, PLAIN_SIDE } from '@/lib/showcase'
import { Button } from '@/ui/Button'
import { useToast } from '@/ui/Toast'
import { useFileUrl } from '@/ui/useFileUrl'

const SIDE: Record<ProfileImage, number> = { avatarFileId: PLAIN_SIDE.avatar, bannerFileId: PLAIN_SIDE.banner, aboutFileId: COPY_SIDE.l }
const LABEL = { avatarFileId: 'settings.profile.avatar', bannerFileId: 'settings.profile.banner', aboutFileId: 'settings.about.image' } as const

/** Photo and banner of the public site. Each change is saved at once, apart from "Save changes". */
export function ProfileImages({ name }: { name: string }) {
  const { t } = useT()
  const profile = useLiveQuery(() => getArtistProfile(), [])
  const avatar = useFileUrl(profile?.avatarFileId)
  const banner = useFileUrl(profile?.bannerFileId)
  if (!profile) return null
  return (
    <div className="grid gap-5">
      <div role="group" aria-label={t('settings.profile.avatar')} className="flex flex-wrap items-center gap-4">
        <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-deep-purple text-2xl font-bold text-on-accent" aria-hidden>
          {avatar ? <img src={avatar} alt="" className="size-full bg-lavender-light object-cover" /> : initials(name)}
        </span>
        <div className="grid min-w-0 flex-1 basis-56 gap-2">
          <p className="text-sm font-semibold">{t('settings.profile.avatar')}</p>
          <p className="text-xs text-ink-soft">{t('settings.profile.avatarHint')}</p>
          <PickImage field="avatarFileId" has={!!profile.avatarFileId} />
        </div>
      </div>
      <div role="group" aria-label={t('settings.profile.banner')} className="grid gap-2">
        <p className="text-sm font-semibold">{t('settings.profile.banner')}</p>
        <p className="text-xs text-ink-soft">{t('settings.profile.bannerHint')}</p>
        {banner && <BannerView key={profile.bannerFileId} url={banner} profile={profile} />}
        <PickImage field="bannerFileId" has={!!profile.bannerFileId} />
      </div>
      <p className="text-xs text-ink-soft">{t('settings.profile.imagesNote')}</p>
    </div>
  )
}

/** How the banner is cut on a wide screen and on a phone, and which part to keep. */
function BannerView({ url, profile }: { url: string; profile: ArtistProfile }) {
  const { t } = useT()
  const [y, setY] = useState(profile.bannerY ?? 50)
  const style = { objectPosition: `50% ${y}%` }
  const save = () => void patchArtistProfile({ bannerY: y })
  return (
    <div className="grid gap-3">
      <div className="flex items-end gap-3">
        {(['pc', 'phone'] as const).map((x) => (
          <figure key={x} className={`grid min-w-0 gap-1 ${x === 'pc' ? 'flex-[5]' : 'flex-[2]'}`}>
            <img src={url} alt="" style={style} className={`w-full rounded-xl bg-lavender-light object-cover ${x === 'pc' ? 'aspect-[5/1]' : 'aspect-[2/1]'}`} />
            <figcaption className="text-xs text-ink-soft">{t(`settings.profile.banner.${x}`)}</figcaption>
          </figure>
        ))}
      </div>
      <label className="grid gap-1 text-xs text-ink-soft">
        {t('settings.profile.bannerY')}
        <input type="range" min={0} max={100} value={y} onChange={(e) => setY(Number(e.target.value))} onPointerUp={save} onKeyUp={save} onBlur={save} className="h-11 w-full accent-deep-purple" />
      </label>
    </div>
  )
}

export function PickImage({ field, has }: { field: ProfileImage; has: boolean }) {
  const { t } = useT()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function change(file?: File) {
    setBusy(true)
    try {
      await setProfileImage(field, file && (await prepareProfileImage(file, file.name, SIDE[field])))
      toast(t(file ? 'settings.profile.imageSaved' : 'settings.profile.imageRemoved'))
    } catch (e) {
      toast(e instanceof PortfolioImageError ? t('portfolio.error.unreadable', { name: file?.name ?? '' }) : t('common.error', { message: (e as Error).message }), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" disabled={busy} icon={<ImagePlus className="size-4" />} onClick={() => input.current?.click()}>
        {t(has ? 'settings.profile.changeImage' : 'settings.profile.addImage')}
      </Button>
      {has && <Button variant="ghost" disabled={busy} icon={<Trash2 className="size-4" />} onClick={() => void change()}>{t('settings.profile.removeImage')}</Button>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label={t(LABEL[field])}
        onChange={(e) => {
          const [file] = e.target.files ?? []
          e.target.value = ''
          if (file) void change(file)
        }}
      />
    </div>
  )
}

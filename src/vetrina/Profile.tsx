/** Top of the home of the public site: the banner, and the card that says who the artist is. */
import { useEffect, useState } from 'react'
import { Check, Clock, Copy, ExternalLink, Link2, Mail, MessageCircle } from 'lucide-react'
import { copyText } from '@/lib/clipboard'
import { mailto } from '@/lib/request'
import { contactEmails, SITE_URL, splitEmails, type ShowcaseData } from '@/lib/showcase'
import { useNow } from '@/lib/useNow'
import { Button } from '@/ui/Button'
import { PILL, StatusPill, STRONG, type SiteImage } from './parts'
import { SiteDialog } from './SiteDialog'
import { SocialIcon } from './SocialIcon'
import type { SiteText } from './text'

type Artist = ShowcaseData['artist']

/** "Checkyart" with the italic "art" of the studio logo. */
export function Wordmark({ name }: { name: string }) {
  if (!name.endsWith('art')) return name
  return <>{name.slice(0, -3)}<em className="font-medium text-deep-purple">art</em></>
}

/** Without a picture it is a plain band: the page never looks unfinished. */
export function Banner({ artist: { banner }, Img }: { artist: Artist; Img: SiteImage }) {
  if (!banner) return <div className="h-32 bg-lavender sm:h-40" />
  return (
    <div className="h-48 bg-lavender sm:h-56 lg:h-72 xl:h-80 2xl:h-90">
      <Img path={banner.image} alt="" className="size-full object-cover" style={{ objectPosition: `50% ${banner.y}%` }} />
    </div>
  )
}

export function ProfileCard({ artist, Img, text }: { artist: Artist; Img: SiteImage; text: SiteText }) {
  const { t } = text
  const [contact, setContact] = useState(false)
  const [email] = contactEmails(artist)
  const bio = artist.bio.trim()
  return (
    <section className="card relative grid grid-cols-1 gap-4 p-5 max-lg:-mt-10 sm:p-6 lg:[@media(min-height:48rem)]:sticky lg:[@media(min-height:48rem)]:top-20 lg:[@media(min-height:48rem)]:max-h-[calc(100dvh-6rem)] lg:[@media(min-height:48rem)]:overflow-y-auto">
      <div className="flex items-end gap-4 max-[22.5rem]:gap-3 lg:flex-col lg:items-stretch">
        <span className="-mt-12 grid size-24 max-[22.5rem]:size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-deep-purple text-2xl font-bold uppercase text-on-accent ring-4 ring-surface lg:mx-auto lg:mt-0 lg:size-44 lg:text-5xl" aria-hidden>
          {artist.avatar ? <Img path={artist.avatar} alt="" className="size-full object-cover" /> : artist.name.trim().slice(0, 2)}
        </span>
        <div className="flex min-w-0 flex-1 items-center justify-between gap-3 max-[22.5rem]:gap-2">
          <h1 className="min-w-0 wrap-anywhere text-2xl font-semibold tracking-tight max-[22.5rem]:text-xl sm:text-3xl"><Wordmark name={artist.name} /></h1>
          {email && (
            <button type="button" onClick={() => setContact(true)} aria-label={t('site.contact.button')} title={t('site.contact.button')} className={`grid size-11 shrink-0 place-items-center rounded-full ${STRONG}`}>
              <MessageCircle className="size-5" />
            </button>
          )}
        </div>
      </div>
      <StatusPill big status={artist.status} className="w-full sm:hidden">{t(`site.status.${artist.status}`)}</StatusPill>
      {bio && <p className="whitespace-pre-line wrap-anywhere text-sm text-ink-soft"><Bio text={bio} /></p>}
      {artist.timezone && <LocalTime zone={artist.timezone} text={text} />}
      <ul className="flex flex-wrap gap-2 border-t border-line pt-4 lg:flex-col lg:gap-0 lg:pt-2">
        {artist.links.map((l) => (
          <li key={l.url} className="min-w-0 max-w-full">
            <a href={l.url} target="_blank" rel="noopener noreferrer" className={`${PILL} max-lg:bg-lavender-light font-semibold text-deep-purple hover:bg-lavender-light lg:w-full lg:px-2`}>
              <SocialIcon url={l.url} className="size-5 shrink-0" /> <span className="truncate">{l.label}</span>
              <ExternalLink className="ml-auto size-3.5 shrink-0 max-lg:hidden" aria-hidden />
            </a>
          </li>
        ))}
        <li><CopyButton value={SITE_URL} label={t('site.copyLink')} t={t} /></li>
      </ul>
      {contact && email && <ContactDialog name={artist.name} email={email} t={t} onClose={() => setContact(false)} />}
    </section>
  )
}

/** The bio as written, with the email addresses ready to tap. */
export const Bio = ({ text }: { text: string }) =>
  splitEmails(text).map((part, i) =>
    i % 2 ? <a key={i} href={`mailto:${part}`} className="-my-2 inline-block break-all py-2 font-semibold text-deep-purple underline underline-offset-4">{part}</a> : part,
  )

function LocalTime({ zone, text: { t, clock } }: { zone: string; text: SiteText }) {
  const time = clock(zone, useNow())
  if (!time) return null
  return (
    <p className="flex items-center gap-2 text-sm text-ink-soft">
      <Clock className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 wrap-anywhere">{t('site.localTime', { time, city: zone.split('/').pop()!.replace(/_/g, ' ') })}</span>
    </p>
  )
}

function CopyButton({ value, label, t }: { value: string; label: string; t: SiteText['t'] }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(false), 2500)
    return () => clearTimeout(timer)
  }, [done])
  return (
    <button type="button" onClick={() => void copyText(value).then(setDone)} className={`${PILL} text-deep-purple hover:bg-lavender-light max-lg:bg-lavender-light lg:w-full lg:px-2`}>
      {done ? <Check className="size-5 shrink-0" aria-hidden /> : <Link2 className="size-5 shrink-0" aria-hidden />}
      <span role="status">{done ? t('site.compose.copied') : label}</span>
    </button>
  )
}

/** Opens the mail app, and gives the address to those who read their mail in a browser. */
function ContactDialog({ name, email, t, onClose }: { name: string; email: string; t: SiteText['t']; onClose: () => void }) {
  const [copied, setCopied] = useState<boolean>()
  return (
    <SiteDialog title={t('site.write.title', { name })} t={t} onClose={onClose}>
      <p className="text-sm text-ink-soft">{t('site.write.body')}</p>
      <p className="select-all break-all rounded-xl bg-lavender-light px-4 py-3 font-semibold text-deep-purple">{email}</p>
      <div className="flex flex-wrap gap-2">
        <a href={mailto(email, t('site.write.subject'), t('site.write.hello', { name }))} className={`${PILL} ${STRONG}`}><Mail className="size-4 shrink-0" aria-hidden /> {t('site.compose.send')}</a>
        <Button variant="secondary" icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />} onClick={() => void copyText(email).then(setCopied)}>{t(copied ? 'site.compose.copied' : 'site.write.copy')}</Button>
      </div>
      {copied === false && <p role="alert" className="text-xs font-semibold text-rose-ink">{t('site.write.copyFailed')}</p>}
    </SiteDialog>
  )
}

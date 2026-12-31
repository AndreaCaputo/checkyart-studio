/**
 * The public site, used both by the site itself and by the preview inside the studio.
 * It knows only `ShowcaseData`: no database, no studio texts, no way to reach private data.
 * Same look as the studio (top bar, cards, eyebrow titles) and the same themes, chosen by the visitor.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Palette, Settings, X } from 'lucide-react'
import { tagsOf } from '@/lib/publicPortfolio'
import { publicStatus, splitEmails, type ShowcaseData, type ShowcaseWork } from '@/lib/showcase'
import { THEMES, type ThemeId } from '@/lib/themes'
import { Button } from '@/ui/Button'
import { PageHeader } from '@/ui/PageHeader'
import { EmptyState, Tag } from '@/ui/plain'
import { ThemeSwatch } from '@/ui/ThemeSwatch'
import { Composer } from './Composer'
import { EYEBROW, Links, PILL, Segments, SOFT, StatusPill, STRONG, WIDTH, type SiteImage, type SiteRoute } from './parts'
import { Services, ServiceView } from './Services'
import { siteText, type SiteLang, type SiteText } from './text'

export type { SiteImage, SiteRoute } from './parts'

/** "Checkyart" with the italic "art" of the studio logo. */
function Wordmark({ name }: { name: string }) {
  if (!name.endsWith('art')) return name
  return <>{name.slice(0, -3)}<em className="font-medium text-deep-purple">art</em></>
}

export function Showcase({ data, Img, lang, onLang, theme, onTheme, route, go }: {
  data: ShowcaseData
  Img: SiteImage
  lang: SiteLang
  onLang: (lang: SiteLang) => void
  /** The caller puts it on the page (data-theme) and remembers it. */
  theme: ThemeId
  onTheme: (theme: ThemeId) => void
  route: SiteRoute
  go: (route: SiteRoute) => void
}) {
  const text = useMemo(() => siteText(lang), [lang])
  const { t } = text
  const { artist } = data
  const [settings, setSettings] = useState(false)
  const service = route.page === 'services' ? data.services.find((s) => s.id === route.id) : undefined
  // Nothing can be asked to a closed service: its page says so.
  const composing = !!service && route.page === 'services' && !!route.compose && publicStatus(service, artist.status) !== 'closed'
  return (
    <div className="flex min-h-dvh flex-col" lang={lang}>
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className={`${WIDTH} flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2`}>
          <button type="button" onClick={() => go({ page: 'portfolio' })} className="flex min-h-12 min-w-0 flex-1 basis-32 items-center gap-2 sm:gap-2.5 rounded-xl sm:flex-none sm:shrink sm:basis-auto">
            <img src="./favicon.svg" alt="" className="size-9 shrink-0" />
            <span className="truncate font-display text-[1.35rem] font-semibold tracking-tight sm:text-2xl"><Wordmark name={artist.name} /></span>
          </button>
          <nav aria-label={t('site.nav.aria')} className="order-last w-full sm:order-none sm:ml-auto sm:w-auto">
            <Segments current="page" value={route.page} onChange={(page) => go({ page })} options={(['portfolio', 'services'] as const).map((p) => ({ value: p, label: t(`site.nav.${p}`) }))} />
          </nav>
          <div className="flex items-center gap-1 sm:gap-2">
            <div role="group" aria-label={t('site.language')}>
              <Segments current="pressed" value={lang} onChange={onLang} options={[{ value: 'it', label: 'IT' }, { value: 'en', label: 'EN' }]} />
            </div>
            <button type="button" onClick={() => setSettings(true)} aria-label={t('site.settings')} title={t('site.settings')} className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors ${SOFT}`}>
              <Settings className="size-5" />
            </button>
          </div>
        </div>
      </header>
      <main className={`${WIDTH} flex-1 py-6 sm:py-8`}>
        {route.page === 'portfolio' && (
          <>
            <Intro data={data} t={t} />
            <Works works={data.works} Img={Img} text={text} />
          </>
        )}
        {route.page === 'services' && !service && (
          <>
            <PageHeader
              title={t('site.nav.services')}
              description={data.services.length ? t(data.services.some((x) => publicStatus(x, artist.status) !== 'closed') ? 'site.services.lead' : 'site.services.leadClosed') : undefined}
              actions={<StatusPill status={artist.status}>{t(`site.status.${artist.status}`)}</StatusPill>}
            />
            <Services data={data} Img={Img} text={text} go={go} />
          </>
        )}
        {service && !composing && (
          <ServiceView key={service.id} service={service} data={data} Img={Img} text={text} onBack={() => go({ page: 'services' })} onCompose={() => go({ page: 'services', id: service.id, compose: true })} />
        )}
        {service && composing && <Composer key={service.id} service={service} data={data} Img={Img} text={text} onBack={() => go({ page: 'services', id: service.id })} />}
      </main>
      {settings && <SettingsDialog theme={theme} onTheme={onTheme} lang={lang} onLang={onLang} t={t} onClose={() => setSettings(false)} />}
      <footer className="border-t border-line bg-surface">
        <div className={`${WIDTH} grid gap-1 py-6 text-xs text-ink-soft`}>
          <p>{t('site.rights', { year: data.updatedAt.slice(0, 4), name: artist.name })}</p>
          <p>{t('site.updated', { date: text.day(data.updatedAt.slice(0, 10)) })}</p>
        </div>
      </footer>
    </div>
  )
}

/** Who the artist is: the profile card of the studio, laid out for a wide page. */
function Intro({ data: { artist }, t }: { data: ShowcaseData; t: SiteText['t'] }) {
  return (
    <section className="card mb-8 overflow-clip">
      <div className="h-14 bg-lavender sm:h-20" />
      <div className="grid grid-cols-1 gap-4 px-5 pb-5 sm:px-7 sm:pb-7">
        <div className="-mt-8 flex items-end justify-between gap-4 sm:-mt-10">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-deep-purple text-xl font-bold uppercase text-on-accent ring-4 ring-surface sm:size-20 sm:text-2xl" aria-hidden>
            {artist.name.trim().slice(0, 2)}
          </span>
          <StatusPill status={artist.status}>{t(`site.status.${artist.status}`)}</StatusPill>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-10">
          <div className="grid min-w-0 grid-cols-1 gap-4">
            <h1 className="wrap-anywhere text-4xl font-semibold tracking-tight sm:text-5xl"><Wordmark name={artist.name} /></h1>
            {artist.links.length > 0 && <div className="flex flex-wrap gap-2 max-md:hidden"><Links data={artist.links} /></div>}
          </div>
          {artist.bio.trim() && <p className="min-w-0 whitespace-pre-line wrap-anywhere text-ink-soft"><Bio text={artist.bio.trim()} /></p>}
          {artist.links.length > 0 && <div className="flex flex-wrap gap-2 md:hidden"><Links data={artist.links} /></div>}
        </div>
      </div>
    </section>
  )
}

/** The bio as written, with the email addresses ready to tap. */
const Bio = ({ text }: { text: string }) =>
  splitEmails(text).map((part, i) =>
    i % 2 ? <a key={i} href={`mailto:${part}`} className="-my-2 inline-block break-all py-2 font-semibold text-deep-purple underline underline-offset-4">{part}</a> : part,
  )

function Works({ works, Img, text: { t, day } }: { works: ShowcaseWork[]; Img: SiteImage; text: SiteText }) {
  const [tag, setTag] = useState<string>()
  const [openId, setOpenId] = useState<string>()
  const tags = useMemo(() => tagsOf(works), [works])
  const shown = works.filter((w) => !tag || w.tags.includes(tag))
  const index = shown.findIndex((w) => w.id === openId)
  if (!works.length) return <EmptyState icon={Palette} title={t('site.works.empty')} />
  return (
    <section>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-2xl font-semibold">{t('site.nav.portfolio')}</h2>
        <p className="text-sm text-ink-soft">{t(shown.length === 1 ? 'site.works_one' : 'site.works_other', { n: shown.length })}</p>
      </div>
      {tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t('site.filter')}>
          {[undefined, ...tags].map((x) => (
            <button key={x ?? ''} type="button" aria-pressed={tag === x} onClick={() => setTag(x)} className={`${PILL} ${tag === x ? STRONG : SOFT}`}>
              <span className="truncate">{x ?? t('site.all')}</span>
            </button>
          ))}
        </div>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
        {shown.map((w) => (
          <li key={w.id} className="min-w-0">
            <button type="button" onClick={() => setOpenId(w.id)} className="card group flex size-full flex-col gap-2 p-2 text-left transition-colors hover:border-soft-purple sm:p-2.5">
              <span className="block aspect-square w-full overflow-hidden rounded-xl bg-lavender-light">
                <Img path={w.thumb} alt="" className="size-full object-contain transition-transform group-hover:scale-[1.03] motion-reduce:transition-none" />
              </span>
              <span className="w-full truncate px-1 text-sm font-semibold">{w.title}</span>
              {w.tags.length > 0 && (
                <span className="flex max-w-full flex-wrap gap-1 px-1 pb-1">{w.tags.map((x) => <Tag key={x}>{x}</Tag>)}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {index >= 0 && <Viewer work={shown[index]} Img={Img} t={t} day={day} onClose={() => setOpenId(undefined)} onPrev={index > 0 ? () => setOpenId(shown[index - 1].id) : undefined} onNext={index < shown.length - 1 ? () => setOpenId(shown[index + 1].id) : undefined} />}
    </section>
  )
}

/** A window over the page; Esc, the X and a tap outside close it. */
function SiteDialog({ title, wide, t, onClose, onKey, children }: { title: string; wide?: boolean; t: SiteText['t']; onClose: () => void; onKey?: (key: string) => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => onKey?.(e.key)}
      className={`card m-auto max-h-[calc(100dvh-1.5rem)] overflow-y-auto p-0 text-ink backdrop:bg-scrim/60 ${wide ? 'w-[min(64rem,calc(100vw-1.5rem))]' : 'w-[min(40rem,calc(100vw-1.5rem))]'}`}
    >
      <div className="grid grid-cols-1 gap-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="min-w-0 wrap-anywhere text-2xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t('site.close')} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-lavender-light">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

/** What a visitor can set for their own device: the studio's themes and the language. */
function SettingsDialog({ theme, onTheme, lang, onLang, t, onClose }: { theme: ThemeId; onTheme: (v: ThemeId) => void; lang: SiteLang; onLang: (v: SiteLang) => void; t: SiteText['t']; onClose: () => void }) {
  return (
    <SiteDialog title={t('site.settings')} t={t} onClose={onClose}>
      <h3 className={`${EYEBROW} font-sans`}>{t('site.theme')}</h3>
      <div role="group" aria-label={t('site.theme')} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {THEMES.map((x) => {
          const on = x.id === theme
          return (
            <button key={x.id} type="button" aria-pressed={on} onClick={() => onTheme(x.id)} className={`rounded-2xl border-2 p-2 text-left transition-colors ${on ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'}`}>
              <ThemeSwatch theme={x} />
              <span className="mt-2 flex min-h-5 items-center justify-between gap-2 px-1 text-sm font-semibold">
                {t(`site.theme.${x.id}`)}
                {on && <span className="grid size-5 place-items-center rounded-full bg-deep-purple text-on-accent"><Check className="size-3.5" aria-hidden /></span>}
              </span>
            </button>
          )
        })}
      </div>
      <h3 className={`${EYEBROW} mt-2 font-sans`}>{t('site.language')}</h3>
      <div role="group" aria-label={t('site.language')}>
        <Segments current="pressed" value={lang} onChange={onLang} options={[{ value: 'it', label: 'Italiano' }, { value: 'en', label: 'English' }]} />
      </div>
      <p className="text-xs text-ink-soft">{t('site.settings.note')}</p>
    </SiteDialog>
  )
}

function Viewer({ work, Img, t, day, onClose, onPrev, onNext }: { work: ShowcaseWork; Img: SiteImage; t: SiteText['t']; day: SiteText['day']; onClose: () => void; onPrev?: () => void; onNext?: () => void }) {
  return (
    <SiteDialog
      wide
      title={work.title}
      t={t}
      onClose={onClose}
      onKey={(key) => {
        if (key === 'ArrowLeft') onPrev?.()
        if (key === 'ArrowRight') onNext?.()
      }}
    >
      <div className="grid max-h-[58dvh] w-full place-items-center overflow-hidden rounded-xl bg-lavender-light sm:h-[58dvh]">
        <Img key={work.image} path={work.image} alt={work.title} className="max-h-[58dvh] max-w-full object-contain" />
      </div>
      {work.description && <p className="whitespace-pre-line text-sm">{work.description}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {work.tags.map((x) => <Tag key={x}>{x}</Tag>)}
        {work.date && <span className="text-xs text-ink-soft">{day(work.date)}</span>}
      </div>
      <div className="flex justify-between gap-2">
        <Button variant="secondary" icon={<ArrowLeft className="size-4" />} disabled={!onPrev} onClick={onPrev}>{t('site.work.prev')}</Button>
        <Button variant="secondary" disabled={!onNext} onClick={onNext}>{t('site.work.next')} <ArrowRight className="size-4" /></Button>
      </div>
    </SiteDialog>
  )
}

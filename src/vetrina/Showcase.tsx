/**
 * The public site, used both by the site itself and by the preview inside the studio.
 * It knows only `ShowcaseData`: no database, no studio texts, no way to reach private data.
 * Same look as the studio (top bar, cards, eyebrow titles) and the same themes, chosen by the visitor.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { ArrowLeft, ArrowRight, Check, Palette, Settings } from 'lucide-react'
import { tagsOf } from '@/lib/publicPortfolio'
import { publicStatus, type ShowcaseData, type ShowcaseWork } from '@/lib/showcase'
import { THEMES, type ThemeId } from '@/lib/themes'
import { Button } from '@/ui/Button'
import { EmptyState, Tag } from '@/ui/plain'
import { ThemeSwatch } from '@/ui/ThemeSwatch'
import { Composer } from './Composer'
import { EYEBROW, PILL, Segments, SOFT, StatusPill, STRONG, WIDE, WIDTH, type SiteImage, type SiteRoute } from './parts'
import { Banner, ProfileCard, Wordmark } from './Profile'
import { Services, ServiceView } from './Services'
import { SiteDialog } from './SiteDialog'
import { siteText, type SiteLang, type SiteText } from './text'

export type { SiteImage, SiteRoute } from './parts'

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
  const home = !service
  const tabs = useRef<HTMLElement>(null)
  const wasHome = useRef(home)
  const where = `${service?.id ?? ''}|${composing}`
  const last = useRef(where)
  const fromLogo = useRef(false)
  // Changing tab keeps the place; leaving a service goes back to the list, not up to the banner.
  useEffect(() => {
    if (last.current === where) return
    last.current = where
    if (home && !wasHome.current && !fromLogo.current) tabs.current?.scrollIntoView()
    else window.scrollTo(0, 0)
    wasHome.current = home
    fromLogo.current = false
  }, [where, home])
  const top = useRef<HTMLDivElement>(null)
  const atTop = useVisible(top, home)
  const over = home && atTop
  const chip = over ? 'bg-surface/90 shadow-sm' : ''
  const toHome = () => {
    fromLogo.current = !home
    go({ page: 'portfolio' })
    window.scrollTo(0, 0)
  }
  return (
    <div className="flex min-h-dvh flex-col" lang={lang}>
      <div ref={top} className="h-px -mb-px" aria-hidden />
      <header className={`sticky top-0 z-20 border-b transition-colors ${over ? 'border-transparent' : 'border-line bg-surface'}`}>
        <div className={`${WIDE} flex items-center justify-between gap-3 py-2`}>
          <button type="button" onClick={toHome} className={`flex min-h-12 min-w-0 items-center gap-2 rounded-full pl-1.5 pr-4 sm:gap-2.5 ${chip}`}>
            <img src="./favicon.svg" alt="" className="size-9 shrink-0" />
            <span className="truncate font-display text-[1.35rem] font-semibold tracking-tight sm:text-2xl"><Wordmark name={artist.name} /></span>
          </button>
          <div className="flex shrink-0 items-center gap-2">
            <StatusPill big status={artist.status} className="max-sm:hidden">{t(`site.status.${artist.status}`)}</StatusPill>
            <button type="button" onClick={() => setSettings(true)} aria-label={t('site.settings')} title={t('site.settings')} className={`grid size-11 shrink-0 place-items-center rounded-full text-deep-purple transition-colors ${over ? `${chip} hover:bg-surface` : 'bg-lavender-light hover:bg-lavender'}`}>
              <Settings className="size-5" />
            </button>
          </div>
        </div>
      </header>
      {home ? (
        <>
          {/* Slides under the top bar, which is see-through until the page is scrolled. */}
          <div className="-mt-[4.0625rem]"><Banner artist={artist} Img={Img} /></div>
          <main className={`${WIDE} grid flex-1 grid-cols-1 content-start items-start gap-6 pb-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8 lg:pt-6 xl:grid-cols-[20rem_minmax(0,1fr)]`}>
            <ProfileCard artist={artist} Img={Img} text={text} />
            <div className="min-w-0">
              <nav ref={tabs} aria-label={t('site.nav.aria')} className="mb-5 flex scroll-mt-20 border-b-2 border-line">
                {(['portfolio', 'services'] as const).map((page) => (
                  <button
                    key={page}
                    type="button"
                    aria-current={route.page === page ? 'page' : undefined}
                    onClick={() => go({ page })}
                    className={`-mb-0.5 min-h-12 border-b-4 px-4 pb-1.5 font-display text-xl font-semibold transition-colors max-sm:flex-1 sm:px-6 sm:text-2xl ${route.page === page ? 'border-deep-purple text-ink' : 'border-transparent text-ink-soft hover:text-deep-purple'}`}
                  >
                    {t(`site.nav.${page}`)}
                  </button>
                ))}
              </nav>
              {route.page === 'portfolio' ? <Works works={data.works} Img={Img} text={text} /> : <Services data={data} Img={Img} text={text} go={go} />}
            </div>
          </main>
        </>
      ) : (
        <main className={`${WIDTH} flex-1 py-6 sm:py-8`}>
          {composing ? (
            <Composer key={service.id} service={service} data={data} Img={Img} text={text} onBack={() => go({ page: 'services', id: service.id })} />
          ) : (
            <ServiceView key={service.id} service={service} data={data} Img={Img} text={text} onBack={() => go({ page: 'services' })} onCompose={() => go({ page: 'services', id: service.id, compose: true })} />
          )}
        </main>
      )}
      {settings && <SettingsDialog theme={theme} onTheme={onTheme} lang={lang} onLang={onLang} t={t} onClose={() => setSettings(false)} />}
      <footer className="border-t border-line bg-surface">
        <div className={`${home ? WIDE : WIDTH} grid gap-1 py-6 text-xs text-ink-soft`}>
          <p>{t('site.rights', { year: data.updatedAt.slice(0, 4), name: artist.name })}</p>
          <p>{t('site.updated', { date: text.day(data.updatedAt.slice(0, 10)) })}</p>
        </div>
      </footer>
    </div>
  )
}

/** Whether a marker at the top of the page is on screen. */
function useVisible(ref: RefObject<HTMLElement | null>, on: boolean) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    if (!on || !ref.current) return
    const watch = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '40px 0px 0px 0px' })
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [ref, on])
  return visible
}

function Works({ works, Img, text: { t, day } }: { works: ShowcaseWork[]; Img: SiteImage; text: SiteText }) {
  const [tag, setTag] = useState<string>()
  const [openId, setOpenId] = useState<string>()
  const tags = useMemo(() => tagsOf(works), [works])
  const shown = works.filter((w) => !tag || w.tags.includes(tag))
  const index = shown.findIndex((w) => w.id === openId)
  if (!works.length) return <EmptyState icon={Palette} title={t('site.works.empty')} />
  return (
    <section>
      <p className="mb-4 text-sm text-ink-soft">{t(shown.length === 1 ? 'site.works_one' : 'site.works_other', { n: shown.length })}</p>
      {tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t('site.filter')}>
          {[undefined, ...tags].map((x) => (
            <button key={x ?? ''} type="button" aria-pressed={tag === x} onClick={() => setTag(x)} className={`${PILL} ${tag === x ? STRONG : SOFT}`}>
              <span className="truncate">{x ?? t('site.all')}</span>
            </button>
          ))}
        </div>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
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

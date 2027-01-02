/**
 * The public site, used both by the site itself and by the preview inside the studio.
 * It knows only `ShowcaseData`: no database, no studio texts, no way to reach private data.
 * Same look as the studio (top bar, cards, eyebrow titles) and the same themes, chosen by the visitor.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Check, Search, Settings } from 'lucide-react'
import { publicStatus, type ShowcaseData } from '@/lib/showcase'
import { THEMES, type ThemeId } from '@/lib/themes'
import { ThemeSwatch } from '@/ui/ThemeSwatch'
import { About, TermsPage } from './About'
import { Composer } from './Composer'
import { EYEBROW, Segments, StatusPill, WIDE, WIDTH, type SiteImage, type SiteRoute } from './parts'
import { Banner, ProfileCard, Wordmark } from './Profile'
import { SearchField, SearchResults } from './Search'
import { Services, ServiceView } from './Services'
import { SiteDialog } from './SiteDialog'
import { siteText, type SiteLang, type SiteText } from './text'
import { Works } from './Works'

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
  /** `replace`: the page left must not come back with the Back button. */
  go: (route: SiteRoute, replace?: boolean) => void
}) {
  const text = useMemo(() => siteText(lang), [lang])
  const { t } = text
  const { artist } = data
  const [settings, setSettings] = useState(false)
  const service = route.page === 'services' ? data.services.find((s) => s.id === route.id) : undefined
  // Nothing can be asked to a closed service: its page says so.
  const composing = !!service && route.page === 'services' && !!route.compose && publicStatus(service, artist.status) !== 'closed'
  const searching = route.page === 'search'
  const terms = route.page === 'terms' ? artist.terms : undefined
  const home = !service && !searching && !terms
  const tabs = ['portfolio', 'services', ...(artist.about ? (['about'] as const) : [])] as const
  // An address without its page (nothing written yet) shows the portfolio.
  const tab = tabs.find((x) => x === route.page) ?? 'portfolio'
  const [tag, setTag] = useState<string>()
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  /** Where the search was opened from, to go back there. */
  const from = useRef<{ route: SiteRoute; y: number }>({ route: { page: 'portfolio' }, y: 0 })
  const openSearch = (text: string) => {
    setQuery(text)
    if (searching) return
    from.current = { route, y: window.scrollY }
    go({ page: 'search' })
  }
  const closeSearch = () => {
    setQuery('')
    go(from.current.route, true)
  }

  const nav = useRef<HTMLElement>(null)
  const where = searching ? 'search' : terms ? 'terms' : service ? `${service.id}|${composing}` : 'home'
  const last = useRef(where)
  const toTop = useRef(false)
  const focusSearch = useRef(false)
  // Changing tab keeps the place; leaving a service goes back to the list, not up to the banner;
  // closing the search goes back to where it was opened.
  useLayoutEffect(() => {
    const before = last.current
    if (before === where) return
    last.current = where
    if (toTop.current || where === 'search') window.scrollTo(0, 0)
    else if (before === 'search' && sameRoute(from.current.route, route)) window.scrollTo(0, from.current.y)
    else if (where === 'home') nav.current?.scrollIntoView()
    else window.scrollTo(0, 0)
    toTop.current = false
    if (focusSearch.current) input.current?.focus()
    focusSearch.current = false
  }, [where, route])
  const top = useRef<HTMLDivElement>(null)
  const atTop = useVisible(top, home)
  const over = home && atTop
  const chip = over ? 'bg-surface/90 shadow-sm' : ''
  const round = `grid size-11 shrink-0 place-items-center rounded-full text-deep-purple transition-colors ${over ? `${chip} hover:bg-surface` : 'bg-lavender-light hover:bg-lavender'}`
  const toHome = () => {
    toTop.current = !home
    setQuery('')
    go({ page: 'portfolio' })
    window.scrollTo(0, 0)
  }
  return (
    <div className="flex min-h-dvh flex-col" lang={lang}>
      <div ref={top} className="h-px -mb-px" aria-hidden />
      <header className={`sticky top-0 z-20 border-b transition-colors ${over ? 'border-transparent' : 'border-line bg-surface'}`}>
        <div className={`${WIDE} flex items-center justify-between gap-3 py-2`}>
          <button type="button" onClick={toHome} className={`flex min-h-12 min-w-0 items-center gap-2 rounded-full pl-1.5 pr-4 sm:gap-2.5 md:shrink-0 ${searching ? 'max-md:hidden' : ''} ${chip}`}>
            <img src="./favicon.svg" alt="" className="size-9 shrink-0" />
            <span className="truncate font-display text-[1.35rem] font-semibold tracking-tight sm:text-2xl"><Wordmark name={artist.name} /></span>
          </button>
          <SearchField input={input} value={searching ? query : ''} open={searching} over={over} onChange={openSearch} onClose={closeSearch} t={t} />
          <div className="flex shrink-0 items-center gap-2">
            {!searching && (
              <button
                type="button"
                onClick={() => {
                  focusSearch.current = true
                  openSearch('')
                }}
                aria-label={t('site.search')}
                className={`${round} md:hidden`}
              >
                <Search className="size-5" />
              </button>
            )}
            <StatusPill big status={artist.status} className={searching ? 'max-md:hidden' : 'max-sm:hidden'}>{t(`site.status.${artist.status}`)}</StatusPill>
            <button type="button" onClick={() => setSettings(true)} aria-label={t('site.settings')} title={t('site.settings')} className={round}>
              <Settings className="size-5" />
            </button>
          </div>
        </div>
      </header>
      {searching && <SearchResults data={data} query={query} Img={Img} text={text} go={go} />}
      {home && (
        <>
          {/* Slides under the top bar, which is see-through until the page is scrolled. */}
          <div className="-mt-[4.0625rem]"><Banner artist={artist} Img={Img} /></div>
          <main className={`${WIDE} grid flex-1 grid-cols-1 content-start items-start gap-6 pb-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8 lg:pt-6 xl:grid-cols-[20rem_minmax(0,1fr)]`}>
            <ProfileCard artist={artist} Img={Img} text={text} />
            <div className="min-w-0">
              <nav ref={nav} aria-label={t('site.nav.aria')} className="mb-5 flex scroll-mt-20 border-b-2 border-line">
                {tabs.map((page) => (
                  <button
                    key={page}
                    type="button"
                    aria-current={tab === page ? 'page' : undefined}
                    onClick={() => go({ page })}
                    className={`-mb-0.5 min-h-12 border-b-4 px-2 pb-1.5 font-display text-lg font-semibold transition-colors max-sm:flex-auto sm:px-6 sm:text-2xl ${tab === page ? 'border-deep-purple text-ink' : 'border-transparent text-ink-soft hover:text-deep-purple'}`}
                  >
                    {t(`site.nav.${page}`)}
                  </button>
                ))}
              </nav>
              {tab === 'portfolio' && <Works works={data.works} tag={tag} onTag={setTag} Img={Img} text={text} />}
              {tab === 'services' && <Services data={data} Img={Img} text={text} go={go} />}
              {tab === 'about' && artist.about && <About about={artist.about} Img={Img} />}
            </div>
          </main>
        </>
      )}
      {service && (
        <main className={`${WIDTH} flex-1 py-6 sm:py-8`}>
          {composing ? (
            <Composer key={service.id} service={service} data={data} Img={Img} text={text} onBack={() => go({ page: 'services', id: service.id })} />
          ) : (
            <ServiceView key={service.id} service={service} data={data} Img={Img} text={text} onBack={() => go({ page: 'services' })} onCompose={() => go({ page: 'services', id: service.id, compose: true })} />
          )}
        </main>
      )}
      {terms && (
        <main className={`${WIDTH} flex-1 py-6 sm:py-8`}>
          <TermsPage terms={terms} t={t} onBack={() => go({ page: 'services' })} />
        </main>
      )}
      {settings && <SettingsDialog theme={theme} onTheme={onTheme} lang={lang} onLang={onLang} t={t} onClose={() => setSettings(false)} />}
      <footer className="border-t border-line bg-surface">
        <div className={`${service || terms ? WIDTH : WIDE} grid justify-items-start gap-1 py-6 text-xs text-ink-soft`}>
          {artist.terms && !terms && <button type="button" onClick={() => go({ page: 'terms' })} className="min-h-11 text-sm font-semibold text-deep-purple underline underline-offset-2">{t('site.terms')}</button>}
          <p>{t('site.rights', { year: data.updatedAt.slice(0, 4), name: artist.name })}</p>
          <p>{t('site.updated', { date: text.day(data.updatedAt.slice(0, 10)) })}</p>
        </div>
      </footer>
    </div>
  )
}

const sameRoute = (a: SiteRoute, b: SiteRoute) => JSON.stringify(a) === JSON.stringify(b)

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

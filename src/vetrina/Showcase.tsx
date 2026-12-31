/**
 * The public site, used both by the site itself and by the preview inside the studio.
 * It knows only `ShowcaseData`: no database, no studio texts, no way to reach private data.
 * Same look as the studio (top bar, cards, eyebrow titles) and the same themes, chosen by the visitor.
 */
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Brush, CalendarClock, Check, ExternalLink, Mail, Palette, RefreshCw, Settings, Users, X } from 'lucide-react'
import type { StudioStatus } from '@/db/types'
import { tagsOf } from '@/lib/publicPortfolio'
import { publicStatus, splitEmails, type ShowcaseData, type ShowcaseService, type ShowcaseWork } from '@/lib/showcase'
import { foldTimer } from '@/lib/serviceStatus'
import { THEMES, type ThemeId } from '@/lib/themes'
import { Button } from '@/ui/Button'
import { PageHeader } from '@/ui/PageHeader'
import { EmptyState, Tag } from '@/ui/plain'
import { ThemeSwatch } from '@/ui/ThemeSwatch'
import { siteText, type SiteLang, type SiteText } from './text'

export type SiteRoute = { page: 'portfolio' } | { page: 'services'; id?: string }
/** Draws a published image: a plain file on the site, a fresh signed copy in the preview. */
export type SiteImage = ComponentType<{ path: string; alt: string; className?: string }>

const TONE: Record<StudioStatus, { dot: string; pill: string }> = {
  open: { dot: 'bg-mint-ink', pill: 'bg-mint text-mint-ink' },
  waitlist: { dot: 'bg-butter-ink', pill: 'bg-butter text-butter-ink' },
  closed: { dot: 'bg-rose-ink', pill: 'bg-rose text-rose-ink' },
}
const WIDTH = 'mx-auto w-full max-w-6xl px-4 sm:px-6'
const PILL = 'inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors'
const SOFT = 'bg-lavender-light text-deep-purple hover:bg-lavender'
const STRONG = 'bg-deep-purple text-on-accent hover:bg-deep-purple-dark'
const EYEBROW = 'text-sm font-bold uppercase tracking-[0.18em] text-deep-purple'

function StatusPill({ status, children }: { status: StudioStatus; children: ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${TONE[status].pill}`}>
      <span className={`size-2 rounded-full ${TONE[status].dot}`} aria-hidden /> {children}
    </span>
  )
}

/** "Checkyart" with the italic "art" of the studio logo. */
function Wordmark({ name }: { name: string }) {
  if (!name.endsWith('art')) return name
  return <>{name.slice(0, -3)}<em className="font-medium text-deep-purple">art</em></>
}

/** The pill with the chosen part in white, as in the studio. */
function Segments<T extends string>({ value, options, onChange, current, className = '' }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; current: 'page' | 'pressed'; className?: string }) {
  return (
    <div className={`flex rounded-full bg-lavender-light p-1 ${className}`}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-current={current === 'page' && on ? 'page' : undefined}
            aria-pressed={current === 'pressed' ? on : undefined}
            onClick={() => onChange(o.value)}
            className={`h-10 min-w-10 flex-1 rounded-full px-2 text-sm sm:px-4 font-semibold transition-colors ${on ? 'bg-surface text-deep-purple shadow-sm' : 'text-ink-soft hover:text-ink'}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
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
              description={data.services.length ? t('site.services.lead') : undefined}
              actions={<StatusPill status={artist.status}>{t(`site.status.${artist.status}`)}</StatusPill>}
            />
            <Services data={data} Img={Img} text={text} go={go} />
          </>
        )}
        {service && <ServiceView key={service.id} service={service} data={data} Img={Img} text={text} onBack={() => go({ page: 'services' })} />}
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

const Links = ({ data }: { data: ShowcaseData['artist']['links'] }) =>
  data.map((l) => (
    <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className={`${PILL} ${SOFT}`}>
      <span className="truncate">{l.label}</span> <ExternalLink className="size-3.5 shrink-0" aria-hidden />
    </a>
  ))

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

function Services({ data, Img, text: { t, euro }, go }: { data: ShowcaseData; Img: SiteImage; text: SiteText; go: (r: SiteRoute) => void }) {
  const groups = useMemo(() => [...new Set(data.services.map((s) => s.category))], [data.services])
  if (!data.services.length) return <EmptyState icon={Brush} title={t('site.services.empty')} />
  return (
    <div className="grid gap-10">
      {groups.map((g) => {
        const services = data.services.filter((s) => s.category === g)
        return (
          <section key={g}>
            {g && <h2 className={`${EYEBROW} mb-3 wrap-anywhere font-sans`}>{g}</h2>}
            <ul className={`grid gap-4 sm:grid-cols-2 ${services.length > 2 ? 'lg:grid-cols-3' : ''}`}>
              {services.map((s) => {
                const status = publicStatus(s, data.artist.status)
                const cover = s.cover ?? s.designs[0]?.image
                return (
                  <li key={s.id} className="min-w-0">
                    <button type="button" onClick={() => go({ page: 'services', id: s.id })} className="card group flex size-full flex-col p-2.5 text-left transition-colors hover:border-soft-purple">
                      <span className="grid aspect-video w-full place-items-center overflow-hidden rounded-xl bg-lavender-light text-soft-purple">
                        {cover ? <Img path={cover} alt="" className={`size-full ${s.cover ? 'object-cover' : 'object-contain'} transition-transform group-hover:scale-[1.02] motion-reduce:transition-none`} /> : <Brush className="size-8" aria-hidden />}
                      </span>
                      <span className="flex w-full flex-1 flex-col gap-3 px-2 pb-1.5 pt-3.5">
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0 wrap-anywhere font-display text-xl font-semibold leading-tight">{s.name}</span>
                          <StatusPill status={status}>{t(`site.service.${status}`)}</StatusPill>
                        </span>
                        <span className="mt-auto flex min-h-6 items-center justify-between gap-3">
                          {s.price !== undefined && <span className="font-semibold text-deep-purple">{t('site.from', { price: euro(s.price) })}</span>}
                          <span className="ml-auto text-xs text-ink-soft">{slotsText(s, status, t)}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function slotsText({ slots }: ShowcaseService, status: StudioStatus, t: SiteText['t']) {
  if (!slots || status === 'closed') return ''
  return t(slots.free === 1 ? 'site.slots_one' : 'site.slots_other', { n: slots.free, total: slots.total })
}

const Block = ({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) => (
  <section className={`card grid grid-cols-1 content-start gap-3 p-5 sm:p-6 ${className}`}>
    <h2 className="text-xl font-semibold">{title}</h2>
    {children}
  </section>
)
const Row = ({ name, note, value }: { name: string; note?: string; value?: string }) => (
  <li className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 first:pt-0 last:border-0 last:pb-0">
    <span className="min-w-0 wrap-anywhere">
      <span className="block text-sm font-semibold">{name}</span>
      {note && <span className="block text-xs text-ink-soft">{note}</span>}
    </span>
    {value && <span className="shrink-0 text-sm font-semibold tabular-nums text-deep-purple">{value}</span>}
  </li>
)
const Fact = ({ icon: Icon, name, children }: { icon: ComponentType<{ className?: string }>; name?: string; children: ReactNode }) => (
  <li className="flex items-center gap-2.5">
    <Icon className="size-4 shrink-0 text-deep-purple" />
    {name && <span className="text-ink-soft">{name}</span>}
    <span className={name ? 'ml-auto text-right font-semibold' : 'font-semibold'}>{children}</span>
  </li>
)

function ServiceView({ service: s, data, Img, text, onBack }: { service: ShowcaseService; data: ShowcaseData; Img: SiteImage; text: SiteText; onBack: () => void }) {
  const { t, euro, day } = text
  const contact = useRef<HTMLElement>(null)
  const { artist } = data
  const status = publicStatus(s, artist.status)
  const { timer } = foldTimer(s)
  const names = (ids: string[]) => (ids.length ? t('site.onlyFor', { names: s.designs.filter((d) => ids.includes(d.id)).map((d) => d.name).join(', ') }) : '')
  const notes = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')
  const when = artist.status === 'closed' ? '' : timer?.start ? t('site.opens', { date: day(timer.start, true) }) : timer?.end && status !== 'closed' ? t('site.closes', { date: day(timer.end, true) }) : ''
  const slots = slotsText(s, status, t)
  const emails = [...new Set(splitEmails(artist.bio).filter((_, i) => i % 2))]
  const reachable = emails.length + artist.links.length > 0
  return (
    <article>
      <button type="button" onClick={onBack} className={`${PILL} mb-3 -ml-4 text-deep-purple hover:bg-lavender-light`}>
        <ArrowLeft className="size-4" /> {t('site.back')}
      </button>
      {/* Phones: cover, summary, details. Wide screens: the summary stays beside the rest. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:gap-5">
        {s.cover && (
          <div className="card min-w-0 p-2.5">
            <Img path={s.cover} alt="" className="max-h-[60dvh] min-h-40 w-full rounded-xl bg-lavender-light object-contain" />
          </div>
        )}
        <div className="card grid min-w-0 grid-cols-1 gap-4 p-5 sm:p-6 lg:sticky lg:top-22 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="grid grid-cols-1 justify-items-start gap-2">
            {s.category && <p className="max-w-full wrap-anywhere text-xs font-bold uppercase tracking-[0.18em] text-deep-purple">{s.category}</p>}
            <h1 className="max-w-full wrap-anywhere text-3xl font-semibold leading-tight tracking-tight">{s.name}</h1>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {s.price !== undefined && <span className="font-display text-2xl font-semibold text-deep-purple">{t('site.from', { price: euro(s.price) })}</span>}
            <StatusPill status={status}>{t(`site.service.${status}`)}</StatusPill>
          </div>
          {s.description && <p className="whitespace-pre-line wrap-anywhere text-sm text-ink-soft">{s.description}</p>}
          {(when || slots || s.deliveryTime || s.revisionsIncluded !== undefined) && (
            <ul className="grid gap-3 border-t border-line pt-4 text-sm">
              {when && <Fact icon={CalendarClock}>{when} ({timer?.tz})</Fact>}
              {slots && <Fact icon={Users}>{slots}</Fact>}
              {s.deliveryTime && <Fact icon={Brush} name={t('site.delivery')}>{t(`site.delivery.${s.deliveryTime}`)}</Fact>}
              {s.revisionsIncluded !== undefined && <Fact icon={RefreshCw} name={t('site.revisions')}>{s.revisionsIncluded}</Fact>}
            </ul>
          )}
          {reachable && <Button size="lg" onClick={() => contact.current?.scrollIntoView({ block: 'center' })}>{t('site.contact.button')}</Button>}
        </div>
        <div className={`grid min-w-0 grid-cols-1 gap-4 lg:col-start-1 ${s.cover ? 'lg:row-start-2' : 'lg:row-span-2 lg:row-start-1'}`}>
          {s.designs.length > 0 && (
            <Block title={t('site.designs')}>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {s.designs.map((d) => (
                  <li key={d.id} className="grid min-w-0 content-start gap-1.5">
                    <Img path={d.image} alt="" className="aspect-square w-full rounded-xl bg-lavender-light object-contain" />
                    <span className="truncate text-sm font-semibold">{d.name}</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}
          {s.addons.length > 0 && (
            <Block title={t('site.addons')}>
              {s.addons.map((g) => (
                <div key={g.id} className="grid gap-3 not-first:mt-3">
                  <div>
                    <h3 className="font-sans text-sm font-semibold text-deep-purple">{g.title}</h3>
                    <p className="text-xs text-ink-soft">{notes(g.subtitle, g.choice === 'single' ? t('site.addons.single') : '')}</p>
                  </div>
                  <ul>{g.options.map((o) => <Row key={o.id} name={o.name} note={notes(o.subtitle, names(o.designIds))} value={o.pct !== undefined ? `+${o.pct}%` : o.price > 0 ? `+${euro(o.price)}` : t('site.free')} />)}</ul>
                </div>
              ))}
            </Block>
          )}
          {s.customizables.length > 0 && (
            <Block title={t('site.customize')}>
              <ul className="grid gap-2 sm:grid-cols-2">
                {s.customizables.map((c) => (
                  <li key={c.id} className="min-w-0 wrap-anywhere rounded-xl bg-canvas px-4 py-3">
                    <span className="block text-sm font-semibold">{c.name}</span>
                    <span className="block text-xs text-ink-soft">{notes(c.note, c.maxColors ? t(c.maxColors === 1 ? 'site.maxColors_one' : 'site.maxColors_other', { n: c.maxColors }) : '', names(c.designIds))}</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}
          {/* Short lists share a row when there is room, whatever their number. */}
          <div className="flex flex-wrap gap-4 empty:hidden">
            {s.packages.length > 0 && (
              <Block title={t('site.packages')} className="min-w-0 flex-1 basis-64">
                <ul>{s.packages.map((p) => <Row key={p.id} name={p.name} note={p.description} value={p.price > 0 ? `+${euro(p.price)}` : t(p.included ? 'site.included' : 'site.free')} />)}</ul>
              </Block>
            )}
            {s.licenses.length > 0 && (
              <Block title={t('site.licenses')} className="min-w-0 flex-1 basis-64">
                <ul>{s.licenses.map((l) => <Row key={l.key} name={t(`site.license.${l.key}`)} value={l.fee ? `+${euro(l.fee)}` : l.fee === undefined && l.pct > 0 ? `+${l.pct}%` : t('site.included')} />)}</ul>
              </Block>
            )}
            {s.discounts.length > 0 && (
              <Block title={t('site.discounts')} className="min-w-0 flex-1 basis-64">
                <ul>{s.discounts.map((d) => <Row key={`${d.minQty}${d.type}`} name={t('site.discount', { n: d.minQty, value: d.type === 'pct' ? `−${d.value}%` : `−${euro(d.value)}` })} />)}</ul>
              </Block>
            )}
          </div>
          {reachable && (
            <section ref={contact} className="rounded-[var(--radius-card)] bg-lavender p-5 sm:p-6">
              <h2 className="text-2xl font-semibold">{t('site.contact.title')}</h2>
              <p className="mt-1 text-sm">{t('site.contact.body', { name: artist.name })}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {emails.map((e) => (
                  <a key={e} href={`mailto:${e}`} className={`${PILL} ${STRONG}`}><Mail className="size-4 shrink-0" aria-hidden /> <span className="truncate">{e}</span></a>
                ))}
                <Links data={artist.links} />
              </div>
            </section>
          )}
        </div>
      </div>
    </article>
  )
}

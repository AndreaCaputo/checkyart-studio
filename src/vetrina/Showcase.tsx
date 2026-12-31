/**
 * The public site, used both by the site itself and by the preview inside the studio.
 * It knows only `ShowcaseData`: no database, no studio texts, no way to reach private data.
 */
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Brush, CalendarClock, ExternalLink, Palette, RefreshCw, X } from 'lucide-react'
import type { StudioStatus } from '@/db/types'
import { tagsOf } from '@/lib/publicPortfolio'
import { publicStatus, splitEmails, type ShowcaseData, type ShowcaseService, type ShowcaseWork } from '@/lib/showcase'
import { foldTimer } from '@/lib/serviceStatus'
import { EmptyState, Tag } from '@/ui/plain'
import { siteText, type SiteLang, type SiteText } from './text'

export type SiteRoute = { page: 'portfolio' } | { page: 'services'; id?: string }
/** Draws a published image: a plain file on the site, a fresh signed copy in the preview. */
export type SiteImage = ComponentType<{ path: string; alt: string; className?: string }>

const TONE: Record<StudioStatus, 'mint' | 'butter' | 'rose'> = { open: 'mint', waitlist: 'butter', closed: 'rose' }
const PILL = 'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors'

export function Showcase({ data, Img, lang, onLang, route, go }: {
  data: ShowcaseData
  Img: SiteImage
  lang: SiteLang
  onLang: (lang: SiteLang) => void
  route: SiteRoute
  go: (route: SiteRoute) => void
}) {
  const text = useMemo(() => siteText(lang), [lang])
  const { t } = text
  const { artist } = data
  const service = route.page === 'services' ? data.services.find((s) => s.id === route.id) : undefined
  const [first, last] = artist.name.endsWith('art') ? [artist.name.slice(0, -3), 'art'] : [artist.name, '']
  return (
    <div className="flex min-h-dvh flex-col" lang={lang}>
      <header className="mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 sm:pt-10">
        <div className="flex items-start justify-between gap-4">
          <h1 className={`min-w-0 break-words font-semibold tracking-tight ${service ? 'text-3xl sm:text-4xl' : 'text-5xl sm:text-7xl'}`}>
            {first}
            {last && <em className="font-medium text-deep-purple">{last}</em>}
          </h1>
          <div className="flex shrink-0 rounded-full bg-lavender-light p-1" role="group" aria-label={t('site.language')}>
            {(['it', 'en'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={l === lang} onClick={() => onLang(l)} className={`h-9 min-w-10 rounded-full px-3 text-xs font-bold uppercase ${l === lang ? 'bg-surface text-deep-purple shadow-sm' : 'text-ink-soft'}`}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {!service && (
          <>
            <div className="mt-4"><Tag tone={TONE[artist.status]}>{t(`site.status.${artist.status}`)}</Tag></div>
            {artist.bio.trim() && <p className="mt-4 max-w-2xl whitespace-pre-line text-ink-soft sm:text-lg"><Bio text={artist.bio} /></p>}
            <Links data={data} />
          </>
        )}
      </header>
      <nav aria-label={t('site.nav.aria')} className="sticky top-0 z-10 mt-6 border-b border-line bg-canvas">
        <div className="mx-auto flex max-w-6xl gap-6 px-4 sm:px-6">
          {(['portfolio', 'services'] as const).map((p) => (
            <button key={p} type="button" aria-current={route.page === p ? 'page' : undefined} onClick={() => go({ page: p })} className={`-mb-px min-h-13 border-b-2 text-base font-semibold ${route.page === p ? 'border-deep-purple text-deep-purple' : 'border-transparent text-ink-soft hover:text-ink'}`}>
              {t(`site.nav.${p}`)}
            </button>
          ))}
        </div>
      </nav>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {route.page === 'portfolio' && <Works works={data.works} Img={Img} text={text} />}
        {route.page === 'services' && !service && <Services data={data} Img={Img} text={text} go={go} />}
        {service && <ServiceView key={service.id} service={service} data={data} Img={Img} text={text} onBack={() => go({ page: 'services' })} />}
      </main>
      <footer className="mt-8 border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-1 px-4 py-6 text-xs text-ink-soft sm:px-6">
          <p>{t('site.rights', { year: data.updatedAt.slice(0, 4), name: artist.name })}</p>
          <p>{t('site.updated', { date: text.day(data.updatedAt.slice(0, 10)) })}</p>
        </div>
      </footer>
    </div>
  )
}

/** The bio as written, with the email addresses ready to tap. */
const Bio = ({ text }: { text: string }) =>
  splitEmails(text).map((part, i) =>
    i % 2 ? <a key={i} href={`mailto:${part}`} className="-my-2 inline-block break-all py-2 font-semibold text-deep-purple underline underline-offset-4">{part}</a> : part,
  )

function Links({ data }: { data: ShowcaseData }) {
  if (!data.artist.links.length) return null
  return (
    <div className="mt-5 flex flex-wrap gap-2">
      {data.artist.links.map((l) => (
        <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className={`${PILL} bg-lavender-light text-deep-purple hover:bg-lavender`}>
          {l.label} <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ))}
    </div>
  )
}

function Works({ works, Img, text: { t, day } }: { works: ShowcaseWork[]; Img: SiteImage; text: SiteText }) {
  const [tag, setTag] = useState<string>()
  const [openId, setOpenId] = useState<string>()
  const tags = useMemo(() => tagsOf(works), [works])
  const shown = works.filter((w) => !tag || w.tags.includes(tag))
  const index = shown.findIndex((w) => w.id === openId)
  if (!works.length) return <EmptyState icon={Palette} title={t('site.works.empty')} />
  return (
    <>
      {tags.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label={t('site.filter')}>
          {[undefined, ...tags].map((x) => (
            <button key={x ?? ''} type="button" aria-pressed={tag === x} onClick={() => setTag(x)} className={`${PILL} ${tag === x ? 'bg-deep-purple text-on-accent' : 'bg-lavender-light text-deep-purple hover:bg-lavender'}`}>
              {x ?? t('site.all')}
            </button>
          ))}
        </div>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3">
        {shown.map((w) => (
          <li key={w.id}>
            <button type="button" onClick={() => setOpenId(w.id)} className="group grid w-full gap-2 text-left">
              <span className="block aspect-square overflow-hidden rounded-2xl bg-lavender-light">
                <Img path={w.thumb} alt="" className="size-full object-contain transition-transform group-hover:scale-[1.03] motion-reduce:transition-none" />
              </span>
              <span className="truncate text-sm font-semibold">{w.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {index >= 0 && <Viewer work={shown[index]} Img={Img} t={t} day={day} onClose={() => setOpenId(undefined)} onPrev={index > 0 ? () => setOpenId(shown[index - 1].id) : undefined} onNext={index < shown.length - 1 ? () => setOpenId(shown[index + 1].id) : undefined} />}
    </>
  )
}

function Viewer({ work, Img, t, day, onClose, onPrev, onNext }: { work: ShowcaseWork; Img: SiteImage; t: SiteText['t']; day: SiteText['day']; onClose: () => void; onPrev?: () => void; onNext?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const step = `${PILL} bg-lavender-light text-deep-purple hover:bg-lavender disabled:pointer-events-none disabled:opacity-40`
  return (
    <dialog
      ref={ref}
      aria-label={work.title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') onPrev?.()
        if (e.key === 'ArrowRight') onNext?.()
      }}
      className="card m-auto max-h-[calc(100dvh-1.5rem)] w-[min(64rem,calc(100vw-1.5rem))] overflow-y-auto p-0 backdrop:bg-scrim/60"
    >
      <div className="grid gap-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="min-w-0 break-words text-2xl font-semibold">{work.title}</h2>
          <button type="button" onClick={onClose} aria-label={t('site.close')} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-lavender-light">
            <X className="size-5" />
          </button>
        </div>
        <div className="grid h-[58dvh] place-items-center overflow-hidden rounded-2xl bg-lavender-light">
          <Img key={work.image} path={work.image} alt={work.title} className="max-h-[58dvh] max-w-full object-contain" />
        </div>
        {work.description && <p className="whitespace-pre-line text-sm">{work.description}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {work.tags.map((x) => <Tag key={x}>{x}</Tag>)}
          {work.date && <span className="text-xs text-ink-soft">{day(work.date)}</span>}
        </div>
        <div className="flex justify-between gap-2">
          <button type="button" className={step} disabled={!onPrev} onClick={onPrev}><ArrowLeft className="size-4" /> {t('site.work.prev')}</button>
          <button type="button" className={step} disabled={!onNext} onClick={onNext}>{t('site.work.next')} <ArrowRight className="size-4" /></button>
        </div>
      </div>
    </dialog>
  )
}

function Services({ data, Img, text: { t, euro }, go }: { data: ShowcaseData; Img: SiteImage; text: SiteText; go: (r: SiteRoute) => void }) {
  const groups = useMemo(() => [...new Set(data.services.map((s) => s.category))], [data.services])
  if (!data.services.length) return <EmptyState icon={Brush} title={t('site.services.empty')} />
  return (
    <div className="grid gap-10">
      {groups.map((g) => (
        <section key={g}>
          {g && <h2 className="mb-4 text-2xl font-semibold">{g}</h2>}
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.services.filter((s) => s.category === g).map((s) => {
              const status = publicStatus(s, data.artist.status)
              const cover = s.cover ?? s.designs[0]?.image
              return (
                <li key={s.id} className="card overflow-clip transition-colors hover:border-soft-purple">
                  <button type="button" onClick={() => go({ page: 'services', id: s.id })} className="flex size-full flex-col text-left">
                    <span className="block aspect-video w-full overflow-hidden bg-lavender-light">{cover && <Img path={cover} alt="" className="size-full object-cover" />}</span>
                    <span className="grid w-full gap-2 p-4">
                      <span className="font-display text-xl font-semibold">{s.name}</span>
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{s.price !== undefined && t('site.from', { price: euro(s.price) })}</span>
                        <Tag tone={TONE[status]}>{t(`site.service.${status}`)}</Tag>
                      </span>
                      <Slots service={s} status={status} t={t} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Slots({ service: { slots }, status, t }: { service: ShowcaseService; status: StudioStatus; t: SiteText['t'] }) {
  if (!slots || status === 'closed') return null
  return <span className="text-xs text-ink-soft">{t(slots.free === 1 ? 'site.slots_one' : 'site.slots_other', { n: slots.free, total: slots.total })}</span>
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid content-start gap-3">
    <h3 className="text-xl font-semibold">{title}</h3>
    {children}
  </section>
)
const Row = ({ name, note, value }: { name: string; note?: string; value?: string }) => (
  <li className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 last:border-0">
    <span className="min-w-0">
      <span className="block text-sm font-semibold">{name}</span>
      {note && <span className="block text-xs text-ink-soft">{note}</span>}
    </span>
    {value && <span className="shrink-0 text-sm font-semibold tabular-nums">{value}</span>}
  </li>
)

function ServiceView({ service: s, data, Img, text, onBack }: { service: ShowcaseService; data: ShowcaseData; Img: SiteImage; text: SiteText; onBack: () => void }) {
  const { t, euro, day } = text
  const status = publicStatus(s, data.artist.status)
  const { timer } = foldTimer(s)
  const names = (ids: string[]) => (ids.length ? t('site.onlyFor', { names: s.designs.filter((d) => ids.includes(d.id)).map((d) => d.name).join(', ') }) : '')
  const notes = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')
  const when = data.artist.status === 'closed' ? '' : timer?.start ? t('site.opens', { date: day(timer.start, true) }) : timer?.end && status !== 'closed' ? t('site.closes', { date: day(timer.end, true) }) : ''
  return (
    <article className="grid gap-8">
      <button type="button" onClick={onBack} className={`${PILL} -ml-4 justify-self-start text-deep-purple hover:bg-lavender-light`}>
        <ArrowLeft className="size-4" /> {t('site.back')}
      </button>
      <div className="grid items-start gap-6 md:grid-cols-2 md:gap-10">
        {s.cover && <Img path={s.cover} alt="" className="w-full rounded-2xl bg-lavender-light object-contain" />}
        <div className="grid gap-4">
          <h2 className="text-4xl font-semibold">{s.name}</h2>
          <div className="flex flex-wrap items-center gap-3">
            {s.price !== undefined && <span className="text-xl font-semibold">{t('site.from', { price: euro(s.price) })}</span>}
            <Tag tone={TONE[status]}>{t(`site.service.${status}`)}</Tag>
            <Slots service={s} status={status} t={t} />
          </div>
          {s.description && <p className="whitespace-pre-line text-ink-soft">{s.description}</p>}
          <ul className="grid gap-2 text-sm">
            {when && <li className="flex items-center gap-2"><CalendarClock className="size-4 text-deep-purple" aria-hidden /> {when} ({timer?.tz})</li>}
            {s.deliveryTime && <li className="flex items-center gap-2"><Brush className="size-4 text-deep-purple" aria-hidden /> {t('site.delivery')}: {t(`site.delivery.${s.deliveryTime}`)}</li>}
            {s.revisionsIncluded !== undefined && <li className="flex items-center gap-2"><RefreshCw className="size-4 text-deep-purple" aria-hidden /> {t('site.revisions')}: {s.revisionsIncluded}</li>}
          </ul>
        </div>
      </div>
      {s.designs.length > 0 && (
        <Block title={t('site.designs')}>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {s.designs.map((d) => (
              <li key={d.id} className="grid gap-1.5">
                <Img path={d.image} alt="" className="aspect-square w-full rounded-2xl bg-lavender-light object-contain" />
                <span className="truncate text-sm font-semibold">{d.name}</span>
              </li>
            ))}
          </ul>
        </Block>
      )}
      <div className="grid gap-8 md:grid-cols-2 md:gap-x-10">
        {s.packages.length > 0 && (
          <Block title={t('site.packages')}>
            <ul>{s.packages.map((p) => <Row key={p.id} name={p.name} note={p.description} value={p.price > 0 ? `+${euro(p.price)}` : t(p.included ? 'site.included' : 'site.free')} />)}</ul>
          </Block>
        )}
        {s.addons.length > 0 && (
          <Block title={t('site.addons')}>
            {s.addons.map((g) => (
              <div key={g.id}>
                <p className="text-sm font-semibold text-deep-purple">{g.title}</p>
                <p className="text-xs text-ink-soft">{notes(g.subtitle, g.choice === 'single' ? t('site.addons.single') : '')}</p>
                <ul>{g.options.map((o) => <Row key={o.id} name={o.name} note={notes(o.subtitle, names(o.designIds))} value={o.pct !== undefined ? `+${o.pct}%` : o.price > 0 ? `+${euro(o.price)}` : t('site.free')} />)}</ul>
              </div>
            ))}
          </Block>
        )}
        {s.customizables.length > 0 && (
          <Block title={t('site.customize')}>
            <ul>{s.customizables.map((c) => <Row key={c.id} name={c.name} note={notes(c.note, c.maxColors ? t(c.maxColors === 1 ? 'site.maxColors_one' : 'site.maxColors_other', { n: c.maxColors }) : '', names(c.designIds))} />)}</ul>
          </Block>
        )}
        <Block title={t('site.licenses')}>
          <ul>{s.licenses.map((l) => <Row key={l.key} name={t(`site.license.${l.key}`)} value={l.fee ? `+${euro(l.fee)}` : l.fee === undefined && l.pct > 0 ? `+${l.pct}%` : t('site.included')} />)}</ul>
        </Block>
        {s.discounts.length > 0 && (
          <Block title={t('site.discounts')}>
            <ul>{s.discounts.map((d) => <Row key={`${d.minQty}${d.type}`} name={t('site.discount', { n: d.minQty, value: d.type === 'pct' ? `−${d.value}%` : `−${euro(d.value)}` })} />)}</ul>
          </Block>
        )}
      </div>
      {data.artist.links.length > 0 && (
        <section className="rounded-[var(--radius-card)] bg-lavender p-6 sm:p-8">
          <h3 className="text-2xl font-semibold">{t('site.contact.title')}</h3>
          <p className="mt-1 text-sm">{t('site.contact.body', { name: data.artist.name })}</p>
          <Links data={data} />
        </section>
      )}
    </article>
  )
}

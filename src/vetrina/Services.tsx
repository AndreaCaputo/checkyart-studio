/** The services of the public site: the list, and the page of one service. */
import { useId, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Brush, CalendarClock, ChevronDown, Mail, Plus, RefreshCw, Sparkles, Users } from 'lucide-react'
import { optionsByDesign, type AddonGroup, type CustomChange } from '@/lib/request'
import { foldTimer } from '@/lib/serviceStatus'
import { contactEmails, lowestPrice, publicStatus, type ShowcaseData, type ShowcaseDesign, type ShowcaseService } from '@/lib/showcase'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/plain'
import { pickDesign } from './draft'
import { TermsLink } from './About'
import { ChatPreview } from './ChatPreview'
import { afterSteps, Block, BottomBar, EYEBROW, Links, PILL, slotsText, SOFT, StatusPill, Steps, STRONG, type SiteImage, type SiteRoute } from './parts'
import type { SiteText } from './text'

const STEPS = ['choose', 'price', 'send'] as const

export function Services({ data, Img, text, go }: { data: ShowcaseData; Img: SiteImage; text: SiteText; go: (r: SiteRoute) => void }) {
  const { t } = text
  const groups = useMemo(() => [...new Set(data.services.map((s) => s.category))], [data.services])
  const [only, setOnly] = useState<string>()
  if (!data.services.length) return <EmptyState icon={Brush} title={t('site.services.empty')} />
  const bookable = data.services.some((s) => publicStatus(s, data.artist.status) !== 'closed')
  const shown = only !== undefined && groups.includes(only) ? [only] : groups
  return (
    <div className="grid grid-cols-1 gap-8">
      <p className="text-sm text-ink-soft">{t(bookable ? 'site.services.lead' : 'site.services.leadClosed')}</p>
      {groups.length > 1 && (
        <div className="-mt-4 flex flex-wrap gap-2" role="group" aria-label={t('site.filter.category')}>
          {[undefined, ...groups].map((g) => (
            <button key={g ?? '*'} type="button" aria-pressed={only === g} onClick={() => setOnly(g)} className={`${PILL} ${only === g ? STRONG : SOFT}`}>
              <span className="truncate">{g === undefined ? t('site.all') : g || t('site.other')}</span>
            </button>
          ))}
        </div>
      )}
      {shown.map((g) => {
        const services = data.services.filter((s) => s.category === g)
        return (
          <section key={g} className="min-w-0">
            {g && (
              <h2 className={`${EYEBROW} mb-3 flex items-center gap-2 font-sans`}>
                <span className="min-w-0 wrap-anywhere">{g}</span>
                <span className="rounded-full bg-lavender-light px-2.5 py-0.5 text-xs tracking-normal">{services.length}</span>
              </h2>
            )}
            <ServiceList services={services} data={data} Img={Img} text={text} go={go} />
          </section>
        )
      })}
      {bookable && (
        <section className="rounded-[var(--radius-card)] bg-lavender p-5 sm:p-6">
          <h2 className="text-xl font-semibold">{t('site.how')}</h2>
          <Steps className="mt-4 sm:grid-cols-3" items={STEPS.map((x) => ({ title: t(`site.how.${x}`), body: x === 'send' && !contactEmails(data.artist).length ? t('site.how.send.copy', { name: data.artist.name }) : t(`site.how.${x}.body`) }))} />
          <h3 className="mt-6 text-lg font-semibold">{t('site.after')}</h3>
          <Steps className="mt-4 sm:grid-cols-2 2xl:grid-cols-4" from={STEPS.length + 1} items={afterSteps(t, data.artist.name, data.artist.status === 'waitlist')} />
          {data.artist.terms && <div className="mt-3"><TermsLink terms={data.artist.terms} t={t} /></div>}
        </section>
      )}
    </div>
  )
}

/** Wide rows: cover, price, delivery. Also the results of a search. */
export function ServiceList({ services, data, Img, text: { t, euro }, go }: { services: ShowcaseService[]; data: ShowcaseData; Img: SiteImage; text: SiteText; go: (r: SiteRoute) => void }) {
  return (
    <ul className="grid grid-cols-1 gap-4">
      {services.map((s) => {
        const status = publicStatus(s, data.artist.status)
        const cover = s.cover ?? s.designs[0]?.image
        const price = lowestPrice(s)
        const facts = [slotsText(s, status, t), s.deliveryTime && `${t('site.delivery')} ${t(`site.delivery.${s.deliveryTime}`)}`].filter(Boolean).join(' · ')
        return (
          <li key={s.id} className="min-w-0">
            <button type="button" onClick={() => go({ page: 'services', id: s.id })} className="card group flex size-full flex-col p-2.5 text-left transition-colors hover:border-soft-purple sm:flex-row sm:gap-3">
              <span className="relative grid aspect-video w-full shrink-0 place-items-center overflow-hidden rounded-xl bg-lavender-light text-soft-purple sm:w-2/5 sm:max-w-md sm:self-start">
                {cover ? <Img path={cover} alt="" className={`size-full ${s.cover ? 'object-cover' : 'object-contain'} transition-transform group-hover:scale-[1.02] motion-reduce:transition-none`} /> : <Brush className="size-8" aria-hidden />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-2 self-stretch px-2 pb-2 pt-3.5 sm:py-2">
                <span className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                  <span className="min-w-0 wrap-anywhere font-display text-xl font-semibold leading-tight xl:text-2xl">{s.name}</span>
                  <StatusPill status={status}>{t(`site.service.${status}`)}</StatusPill>
                </span>
                <span className={price === undefined ? 'text-sm font-semibold text-ink-soft' : 'font-display text-xl font-semibold text-deep-purple'}>{price === undefined ? t('site.compose.unknown') : t('site.from', { price: euro(price) })}</span>
                {s.description.trim() && <span className="line-clamp-2 wrap-anywhere text-sm text-ink-soft max-lg:hidden">{s.description.trim()}</span>}
                <span className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1">
                  <span className="text-sm text-ink-soft empty:hidden">{facts}</span>
                  <span className={`${PILL} ml-auto justify-center max-sm:w-full lg:min-w-44 ${status === 'closed' ? SOFT : 'bg-deep-purple text-on-accent group-hover:bg-deep-purple-dark'}`}>
                    {t(status === 'closed' ? 'site.details' : 'site.compose.short')} <ArrowRight className="size-4" aria-hidden />
                  </span>
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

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

/** Paid extras as a price list, free changes as chips. */
function Options({ groups, customs, titled, text: { t, euro } }: { groups: AddonGroup[]; customs: CustomChange[]; /** Off when the page already names the only group. */ titled: boolean; text: SiteText }) {
  return (
    <>
      {groups.map((g) => (
        <div key={g.id} className="min-w-0">
          {titled && (
            <p className="mb-1.5 wrap-anywhere text-xs text-ink-soft">
              <span className="font-semibold text-deep-purple">{g.title}</span>
              {[g.choice === 'single' && t('site.addons.single'), g.subtitle].filter(Boolean).map((x) => ` · ${x}`)}
            </p>
          )}
          <ul>
            {g.options.map((o) => (
              <Row key={o.id} name={o.name} note={o.subtitle} value={o.pct !== undefined ? `+${o.pct}%` : o.price > 0 ? `+${euro(o.price)}` : t('site.free')} />
            ))}
          </ul>
        </div>
      ))}
      {customs.length > 0 && (
        <div className="min-w-0">
          <p className="mb-1.5 text-xs font-semibold text-deep-purple">{t('site.compose.free')}</p>
          <ul className="flex flex-wrap gap-1.5">
            {customs.map((c) => (
              <li key={c.id} className="min-w-0 max-w-full wrap-anywhere rounded-xl bg-lavender-light px-3 py-1.5 text-xs">
                <span className="font-semibold">{c.name}</span>
                <span className="text-ink-soft">{[c.note, c.maxColors && t(c.maxColors === 1 ? 'site.maxColors_one' : 'site.maxColors_other', { n: c.maxColors })].filter(Boolean).map((x) => ` · ${x}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

export function ServiceView({ service: s, data, Img, text, onBack, onCompose }: { service: ShowcaseService; data: ShowcaseData; Img: SiteImage; text: SiteText; onBack: () => void; onCompose: () => void }) {
  const { t, euro, day } = text
  const contact = useRef<HTMLElement>(null)
  const { artist } = data
  const status = publicStatus(s, artist.status)
  const open = status !== 'closed'
  const { timer } = foldTimer(s)
  const when = artist.status === 'closed' ? '' : timer?.start ? t('site.opens', { date: day(timer.start, true) }) : timer?.end && open ? t('site.closes', { date: day(timer.end, true) }) : ''
  const slots = slotsText(s, status, t)
  const emails = contactEmails(artist)
  const reachable = emails.length + artist.links.length > 0
  const lowest = lowestPrice(s)
  const price = lowest === undefined ? t('site.compose.unknown') : t('site.from', { price: euro(lowest) })
  const { designs, every, order } = useMemo(() => optionsByDesign(s), [s])
  const detailed = designs.some((d) => d.groups.length + d.customs.length > 0)
  const [only] = s.addons.length === 1 ? s.addons : []
  const groupNote = only && designs.some((d) => d.groups.length > 0) && [only.title, only.choice === 'single' && t('site.addons.single'), only.subtitle].filter(Boolean).join(' · ')
  const compose = (designId: string) => {
    pickDesign(s, designId)
    onCompose()
  }
  const terms = [s.packages, s.licenses, s.discounts].filter((l) => l.length > 0).length
  return (
    <article>
      <button type="button" onClick={onBack} className={`${PILL} mb-3 -ml-4 text-deep-purple hover:bg-lavender-light`}>
        <ArrowLeft className="size-4" /> {t('site.back')}
      </button>
      {/* Phones: cover, summary, details. Wide screens: the summary stays beside the rest. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:gap-5">
        {s.cover && (
          <div className="card min-w-0 p-2.5">
            <Img path={s.cover} alt="" className="max-h-[60dvh] min-h-40 w-full rounded-xl bg-lavender-light object-contain" />
          </div>
        )}
        <div className="card grid min-w-0 grid-cols-1 gap-4 p-5 sm:p-6 lg:sticky lg:top-22 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="grid grid-cols-1 justify-items-start gap-2">
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              {s.category && <p className="min-w-0 wrap-anywhere text-xs font-bold uppercase tracking-[0.18em] text-deep-purple">{s.category}</p>}
              <StatusPill status={status}>{t(`site.service.${status}`)}</StatusPill>
            </div>
            <h1 className="max-w-full wrap-anywhere text-3xl font-semibold leading-tight tracking-tight">{s.name}</h1>
          </div>
          <p className={`font-display font-semibold text-deep-purple ${lowest === undefined ? 'text-lg' : 'text-3xl'}`}>{price}</p>
          {s.description && <p className="whitespace-pre-line wrap-anywhere text-sm text-ink-soft">{s.description}</p>}
          {(when || slots || s.deliveryTime || s.revisionsIncluded !== undefined) && (
            <ul className="grid gap-3 border-t border-line pt-4 text-sm">
              {when && <Fact icon={CalendarClock}>{when} ({timer?.tz})</Fact>}
              {slots && <Fact icon={Users}>{slots}</Fact>}
              {s.deliveryTime && <Fact icon={Brush} name={t('site.delivery')}>{t(`site.delivery.${s.deliveryTime}`)}</Fact>}
              {s.revisionsIncluded !== undefined && <Fact icon={RefreshCw} name={t('site.revisions')}>{s.revisionsIncluded}</Fact>}
            </ul>
          )}
          <div className="grid gap-2 empty:hidden">
            {/* On phones this button is in the bar that stays at the bottom. */}
            {open && <Button size="lg" className="max-lg:hidden" icon={<Sparkles className="size-4 shrink-0" />} onClick={onCompose}>{t('site.compose')}</Button>}
            {reachable && <Button size="lg" variant={open ? 'secondary' : 'primary'} onClick={() => contact.current?.scrollIntoView({ block: 'center' })}>{t('site.contact.button')}</Button>}
          </div>
        </div>
        <div className={`grid min-w-0 grid-cols-1 gap-4 lg:col-start-1 ${s.cover ? 'lg:row-start-2' : 'lg:row-span-2 lg:row-start-1'}`}>
          {designs.length > 0 && (
            <Block title={t('site.designs')}>
              {detailed && <p className="-mt-2 wrap-anywhere text-sm text-ink-soft">{groupNote || t('site.designs.hint')}</p>}
              <ul className={detailed ? 'grid grid-cols-1 gap-3 md:grid-cols-2' : 'grid grid-cols-2 gap-3 sm:grid-cols-4'}>
                {designs.map(({ design: d, groups, customs }) =>
                  detailed ? (
                    <DesignCard key={d.id} design={d} price={d.price ?? s.price} count={groups.reduce((n, g) => n + g.options.length, customs.length)} Img={Img} text={text} onChoose={open ? () => compose(d.id) : undefined}>
                      <Options groups={groups} customs={customs} titled={!only} text={text} />
                    </DesignCard>
                  ) : (
                    <li key={d.id} className="grid min-w-0 content-start justify-items-start gap-1.5">
                      <Img path={d.image} alt="" className="aspect-square w-full rounded-xl bg-lavender-light object-contain" />
                      <span className="max-w-full truncate text-sm font-semibold">{d.name}</span>
                      {d.price !== undefined && <span className="text-xs text-ink-soft">{euro(d.price)}</span>}
                      {open && <Choose name={d.name} t={t} onClick={() => compose(d.id)} />}
                    </li>
                  ),
                )}
              </ul>
            </Block>
          )}
          <ChatPreview designs={s.designs} Img={Img} t={t} />
          {every.groups.length + every.customs.length > 0 && (
            <Block title={t(designs.length ? 'site.everyDesign' : 'site.customize')}>
              <Options groups={every.groups} customs={every.customs} titled text={text} />
            </Block>
          )}
          {order.length > 0 && (
            <Block title={t('site.compose.serviceAddons')}>
              <Options groups={order} customs={[]} titled text={text} />
            </Block>
          )}
          {terms > 0 && (
            <section className={`card grid grid-cols-1 gap-x-8 gap-y-6 p-5 sm:p-6 ${terms > 1 ? 'sm:grid-cols-2' : ''} ${terms > 2 ? 'xl:grid-cols-3' : ''}`}>
              {s.packages.length > 0 && (
                <Terms title={t('site.packages')}>{s.packages.map((p) => <Row key={p.id} name={p.name} note={p.description} value={p.price > 0 ? `+${euro(p.price)}` : t(p.included ? 'site.included' : 'site.free')} />)}</Terms>
              )}
              {s.licenses.length > 0 && (
                <Terms title={t('site.licenses')}>{s.licenses.map((l) => <Row key={l.key} name={t(`site.license.${l.key}`)} value={l.fee ? `+${euro(l.fee)}` : l.fee === undefined && l.pct > 0 ? `+${l.pct}%` : t('site.included')} />)}</Terms>
              )}
              {s.discounts.length > 0 && (
                <Terms title={t('site.discounts')}>{s.discounts.map((d) => <Row key={`${d.minQty}${d.type}`} name={t('site.discount', { n: d.minQty, value: d.type === 'pct' ? `−${d.value}%` : `−${euro(d.value)}` })} />)}</Terms>
              )}
            </section>
          )}
          {(open || reachable) && (
            <section ref={contact} className="rounded-[var(--radius-card)] bg-lavender p-5 sm:p-6">
              <h2 className="text-2xl font-semibold">{t('site.contact.title')}</h2>
              <p className="mt-1 text-sm">{t(!open ? 'site.contact.body' : reachable ? 'site.contact.compose' : 'site.contact.composeOnly', { name: artist.name })}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {open && <button type="button" onClick={onCompose} className={`${PILL} ${STRONG}`}><Sparkles className="size-4 shrink-0" aria-hidden /> {t('site.compose')}</button>}
                {emails.map((e) => (
                  <a key={e} href={`mailto:${e}`} className={`${PILL} ${open ? SOFT : STRONG}`}><Mail className="size-4 shrink-0" aria-hidden /> <span className="truncate">{e}</span></a>
                ))}
                <Links data={artist.links} />
              </div>
            </section>
          )}
        </div>
      </div>
      {open && (
        <BottomBar label={s.name} value={price} small={lowest === undefined}>
          <Button className="shrink-0" icon={<Sparkles className="size-4 shrink-0" />} onClick={onCompose}>{t('site.compose.short')}</Button>
        </BottomBar>
      )}
    </article>
  )
}

/** On phones the options open with a tap, or a few designs would fill many screens. */
function DesignCard({ design: d, price, count, Img, text: { t, euro }, onChoose, children }: { design: ShowcaseDesign; price?: number; count: number; Img: SiteImage; text: SiteText; onChoose?: () => void; children: ReactNode }) {
  const [shown, setShown] = useState(false)
  const id = useId()
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line p-3">
      <div className="flex items-center gap-3">
        <Img path={d.image} alt="" className="size-24 shrink-0 rounded-xl bg-lavender-light object-contain" />
        <div className="grid min-w-0 flex-1 justify-items-start gap-1">
          <h3 className="max-w-full wrap-anywhere text-lg font-semibold leading-tight">{d.name}</h3>
          {price !== undefined && <p className="text-sm font-semibold text-deep-purple">{euro(price)}</p>}
          {onChoose && <Choose name={d.name} t={t} onClick={onChoose} />}
        </div>
      </div>
      {count > 0 && (
        <>
          <button type="button" aria-expanded={shown} aria-controls={id} onClick={() => setShown(!shown)} className="flex min-h-11 items-center justify-between gap-2 border-t border-line pt-2 text-left text-sm font-semibold text-deep-purple md:hidden">
            {t(count === 1 ? 'site.options_one' : 'site.options_other', { n: count })}
            <ChevronDown className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${shown ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          <div id={id} className={`min-w-0 flex-col gap-3 md:flex ${shown ? 'flex' : 'hidden'}`}>{children}</div>
        </>
      )}
    </li>
  )
}
const Choose = ({ name, t, onClick }: { name: string; t: SiteText['t']; onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label={t('site.chooseAria', { name })} className={`${PILL} ${SOFT}`}>
    <Plus className="size-4 shrink-0" aria-hidden /> {t('site.choose')}
  </button>
)
const Terms = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="min-w-0">
    <h2 className="mb-3 text-xl font-semibold">{title}</h2>
    <ul>{children}</ul>
  </div>
)

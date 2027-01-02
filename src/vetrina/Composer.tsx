/** The page where a visitor builds a request, sees an estimate and sends it from their own mail app. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Check, Copy, Mail, Minus, Plus, RotateCcw, Trash2, Undo2, X } from 'lucide-react'
import { flushSync } from 'react-dom'
import type { UUID } from '@/db/types'
import { copyText } from '@/lib/clipboard'
import { nextDiscount } from '@/lib/priceOrder'
import {
  addonGroups, addPick, customsFor, emptyDraft, estimate, mailto, MAX_COLORS, MAX_MAILTO, MAX_PICKS, requestText, toggleOption, type Pick, type PickedCustom, type RequestDraft,
} from '@/lib/request'
import { licenseExtra } from '@/lib/serviceOptions'
import { contactEmails, publicStatus, type ShowcaseData, type ShowcaseService } from '@/lib/showcase'
import { Button } from '@/ui/Button'
import { TermsLink } from './About'
import { readDraft, saveDraft } from './draft'
import { afterSteps, Block, BottomBar, Links, PILL, Steps, STRONG, type SiteImage } from './parts'
import type { SiteText } from './text'

const SWATCH =
  'size-8 cursor-pointer appearance-none rounded-full border-0 bg-transparent p-0 [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-line [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-line'
const FIELD = 'w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-ink-soft focus:border-deep-purple'

export function Composer({ service: s, data: { artist, updatedAt }, Img, text, onBack }: { service: ShowcaseService; data: ShowcaseData; Img: SiteImage; text: SiteText; onBack: () => void }) {
  const { t, euro } = text
  const [draft, change] = useState(() => readDraft(s))
  /** The draft before choices were thrown away, until the next edit. */
  const [undo, setUndo] = useState<RequestDraft>()
  const setDraft = (fn: (d: RequestDraft) => RequestDraft) => {
    setUndo(undefined)
    change(fn)
  }
  const drop = (next: RequestDraft, lost: boolean) => {
    setUndo(lost ? draft : undefined)
    change(next)
  }
  const dropPicks = (gone: (p: Pick) => boolean) => {
    const out = draft.picks.filter(gone)
    drop({ ...draft, picks: draft.picks.filter((p) => !gone(p)) }, out.length > 1 || out.some((p) => p.addons.length > 0 || p.customs.length > 0))
  }
  const summary = useRef<HTMLElement>(null)
  /** Not kept in the draft: the terms may change before the next visit. */
  const [accepted, setAccepted] = useState(false)
  useEffect(() => saveDraft(s.id, draft), [s.id, draft])

  const editPick = (key: string, fn: (p: Pick) => Partial<Pick>) => setDraft((d) => ({ ...d, picks: d.picks.map((p) => (p.key === key ? { ...p, ...fn(p) } : p)) }))
  const removePick = (key: string) => dropPicks((p) => p.key === key)
  const toggleDesign = (id: UUID) => (draft.picks.some((p) => p.designId === id) ? dropPicks((p) => p.designId === id) : setDraft((d) => addPick(d, id)))

  const waitlist = publicStatus(s, artist.status) === 'waitlist'
  const price = useMemo(() => estimate(s, draft), [s, draft])
  const ready = draft.picks.length > 0
  const total = price ? euro(price.total) : t('site.compose.unknown')
  const off = (d: { type: 'pct' | 'amount'; value: number }) => (d.type === 'pct' ? `−${d.value}%` : `−${euro(d.value)}`)
  const next = nextDiscount(s.discounts.map((d, i) => ({ id: String(i), ...d })), draft.picks.length)
  const chosen = s.designs
    .map((d) => ({ name: d.name, n: draft.picks.filter((p) => p.designId === d.id).length }))
    .filter((d) => d.n > 0)
    .map((d) => (d.n > 1 ? `${d.name} ×${d.n}` : d.name))
    .join(', ')
  const orderAddons = addonGroups(s)
  const extraPackages = s.packages.filter((p) => !p.included)

  return (
    <article>
      <button type="button" onClick={onBack} className={`${PILL} mb-3 -ml-4 text-deep-purple hover:bg-lavender-light`}>
        <ArrowLeft className="size-4" /> {t('site.compose.back')}
      </button>
      <div className="mb-6 grid gap-2">
        <p className="wrap-anywhere text-xs font-bold uppercase tracking-[0.18em] text-deep-purple">{s.name}</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('site.compose')}</h1>
        <p className="text-ink-soft">{t('site.compose.lead')}</p>
        {waitlist && <p className="justify-self-start rounded-xl bg-butter px-4 py-2.5 text-sm font-semibold text-butter-ink">{t('site.compose.waitlist')}</p>}
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5">
        <div className="grid min-w-0 grid-cols-1 gap-4">
          {s.designs.length > 0 ? (
            <Block title={t('site.compose.designs')}>
              <p className="-mt-2 text-sm text-ink-soft">{t('site.compose.designs.hint')}</p>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {s.designs.map((d) => {
                  const n = draft.picks.filter((p) => p.designId === d.id).length
                  return (
                    <li key={d.id} className="min-w-0">
                      <button type="button" aria-pressed={n > 0} onClick={() => toggleDesign(d.id)} className={`relative grid w-full gap-1.5 rounded-2xl border-2 p-1.5 text-left transition-colors ${n ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'}`}>
                        <Img path={d.image} alt="" className="aspect-square w-full rounded-xl bg-lavender-light object-contain" />
                        <span className="truncate px-1 text-sm font-semibold">{d.name}</span>
                        {d.price !== undefined && <span className="px-1 text-xs text-ink-soft">{euro(d.price)}</span>}
                        {n > 0 && (
                          <span className="absolute right-3 top-3 grid h-7 min-w-7 place-items-center rounded-full bg-deep-purple px-1.5 text-xs font-bold text-on-accent" aria-hidden>
                            {n > 1 ? `×${n}` : <Check className="size-4" />}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Block>
          ) : (
            <Block title={t('site.compose.items')}>
              <div className="flex items-center gap-3">
                <Button variant="secondary" aria-label={t('site.compose.less')} disabled={draft.picks.length < 2} onClick={() => removePick(draft.picks[draft.picks.length - 1].key)}><Minus className="size-4" /></Button>
                <span className="min-w-10 text-center text-xl font-semibold tabular-nums" aria-live="polite">{draft.picks.length}</span>
                <Button variant="secondary" aria-label={t('site.compose.more')} disabled={draft.picks.length >= MAX_PICKS} onClick={() => setDraft((d) => addPick(d))}><Plus className="size-4" /></Button>
              </div>
            </Block>
          )}

          {draft.picks.map((p, i) => {
            const design = s.designs.find((d) => d.id === p.designId)
            const groups = p.designId ? addonGroups(s, p.designId) : []
            const customs = customsFor(s, p.designId)
            // Pieces without a design have nothing to show when they have no options.
            if (!design && !customs.length) return null
            const same = draft.picks.filter((x) => x.designId === p.designId)
            const name = `${design?.name ?? t('site.compose.item')}${same.length > 1 ? ` ${same.indexOf(p) + 1}/${same.length}` : ''}`
            const base = design?.price ?? s.price ?? 0
            return (
              <section key={p.key} className="card grid grid-cols-1 gap-4 p-5 sm:p-6" aria-label={name}>
                <div className="flex items-center gap-3">
                  {design && <Img path={design.image} alt="" className="size-14 shrink-0 rounded-xl bg-lavender-light object-contain" />}
                  <h2 className="min-w-0 flex-1 wrap-anywhere text-xl font-semibold">{name}</h2>
                  {(design || i > 0) && (
                    <button type="button" onClick={() => removePick(p.key)} aria-label={t('site.compose.remove', { name })} title={t('site.compose.remove', { name })} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-lavender-light">
                      <Trash2 className="size-4.5" />
                    </button>
                  )}
                </div>
                {!groups.length && !customs.length && <p className="text-sm text-ink-soft">{t('site.compose.nothing')}</p>}
                <Addons groups={groups} base={base} chosen={p.addons} text={text} onToggle={(g, id) => editPick(p.key, (x) => ({ addons: toggleOption(x.addons, g, id) }))} />
                {customs.length > 0 && (
                  <fieldset className="grid min-w-0 grid-cols-1 gap-2">
                    <legend className="mb-2 text-sm font-semibold text-deep-purple">{t('site.compose.free')}</legend>
                    <div className="grid grid-cols-1 items-start gap-2 md:grid-cols-2">{customs.map((c) => (
                      <CustomRow
                        key={c.id}
                        name={c.name}
                        note={[c.note, c.maxColors ? t(c.maxColors === 1 ? 'site.maxColors_one' : 'site.maxColors_other', { n: c.maxColors }) : ''].filter(Boolean).join(' · ')}
                        max={c.maxColors ?? MAX_COLORS}
                        value={p.customs.find((x) => x.id === c.id)}
                        t={t}
                        onChange={(patch) =>
                          editPick(p.key, (x) => {
                            const old = x.customs.find((y) => y.id === c.id)
                            if (!patch) return { customs: x.customs.filter((y) => y.id !== c.id) }
                            return { customs: old ? x.customs.map((y) => (y === old ? { ...y, ...patch } : y)) : [...x.customs, { id: c.id, text: '', colors: [], ...patch }] }
                          })
                        }
                      />
                    ))}</div>
                  </fieldset>
                )}
                {design && draft.picks.length < MAX_PICKS && (
                  <Button variant="ghost" size="sm" className="min-h-11 justify-self-start" icon={<Plus className="size-4" />} onClick={() => setDraft((d) => addPick(d, design.id))}>{t('site.compose.again')}</Button>
                )}
              </section>
            )
          })}

          {orderAddons.length > 0 && (
            <Block title={t('site.compose.serviceAddons')}>
              <Addons groups={orderAddons} base={s.price ?? 0} chosen={draft.addons} text={text} onToggle={(g, id) => setDraft((d) => ({ ...d, addons: toggleOption(d.addons, g, id) }))} />
            </Block>
          )}
          {s.packages.length > 0 && (
            <Block title={t('site.packages')}>
              <div className="grid gap-2">
                {s.packages.filter((p) => p.included).map((p) => (
                  <p key={p.id} className="flex min-h-12 items-center gap-3 rounded-xl bg-canvas px-4 py-2.5 text-sm">
                    <Check className="size-4 shrink-0 text-deep-purple" aria-hidden />
                    <span className="min-w-0 flex-1 wrap-anywhere font-semibold">{p.name}</span>
                    <span className="shrink-0 font-semibold text-deep-purple">{p.price > 0 ? `+${euro(p.price)}` : t('site.included')}</span>
                  </p>
                ))}
                {extraPackages.map((p) => (
                  <Choice key={p.id} name={p.name} note={p.description} value={p.price > 0 ? `+${euro(p.price)}` : t('site.free')} on={draft.packages.includes(p.id)} onChange={() => setDraft((d) => ({ ...d, packages: d.packages.includes(p.id) ? d.packages.filter((x) => x !== p.id) : [...d.packages, p.id] }))} />
                ))}
              </div>
            </Block>
          )}
          {s.licenses.length > 1 && (
            <Block title={t('site.compose.license')}>
              <div className="grid gap-2" role="radiogroup" aria-label={t('site.compose.license')}>
                {s.licenses.map((l) => (
                  <Choice key={l.key} radio="license" name={t(`site.license.${l.key}`)} value={licenseExtra(l, euro) ?? t('site.included')} on={draft.license === l.key} onChange={() => setDraft((d) => ({ ...d, license: l.key }))} />
                ))}
              </div>
            </Block>
          )}
          <Block title={t('site.compose.about')}>
            <label className="grid gap-1.5 text-sm font-semibold">
              {t('site.compose.name')}
              <input className={`${FIELD} font-normal`} value={draft.name} maxLength={80} autoComplete="nickname" onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">
              {t('site.compose.notes')}
              <textarea className={`${FIELD} min-h-28 font-normal`} value={draft.notes} maxLength={2000} placeholder={t('site.compose.notes.hint')} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
            </label>
          </Block>
          <section className="rounded-[var(--radius-card)] bg-lavender p-5 sm:p-6">
            <h2 className="text-xl font-semibold">{t('site.after')}</h2>
            <Steps className="mt-4 sm:grid-cols-2" items={afterSteps(t, artist.name, waitlist)} />
          </section>
        </div>

        <section ref={summary} className="card grid min-w-0 scroll-mt-32 grid-cols-1 gap-4 p-5 sm:p-6 lg:sticky lg:top-22 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto" aria-label={t('site.compose.summary')}>
          <h2 className="text-xl font-semibold">{t('site.compose.summary')}</h2>
          {!ready && <p className="text-sm text-ink-soft">{t('site.compose.empty')}</p>}
          {ready && (
            <>
              <ul className="grid gap-2 text-sm">
                <Line name={t(`site.compose.${s.designs.length ? 'count' : 'pieces'}_${draft.picks.length === 1 ? 'one' : 'other'}`, { n: draft.picks.length })} value={price && euro(price.base)} note={chosen} />
                {!!price?.discount && <Line name={t('site.compose.discount')} value={`−${euro(price.discount)}`} />}
                {!!price?.addons && <Line name={t('site.addons')} value={`+${euro(price.addons)}`} />}
                {!!price?.packages && <Line name={t('site.packages')} value={`+${euro(price.packages)}`} />}
                {!!price?.commercial && <Line name={t(`site.license.${draft.license}`)} value={`+${euro(price.commercial)}`} />}
              </ul>
              {next && <p className="rounded-xl bg-butter px-3.5 py-2 text-xs font-semibold text-butter-ink">{t('site.compose.nextDiscount', { n: next.minQty - draft.picks.length, value: off(next) })}</p>}
              <div className="grid gap-1 border-t border-line pt-4">
                <p className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{t('site.compose.estimate')}</span>
                  <span className={`font-display font-semibold text-deep-purple ${price ? 'text-3xl' : 'text-lg'}`} aria-live="polite">{total}</span>
                </p>
                {price && <p className="text-xs text-ink-soft">{t('site.compose.estimate.note', { name: artist.name })}</p>}
              </div>
              <Send service={s} draft={draft} artist={artist} waitlist={waitlist} total={total} termsDate={text.day(updatedAt.slice(0, 10))} accepted={accepted} onAccept={setAccepted} t={t} />
              <Button variant="ghost" size="sm" className="min-h-11" icon={<RotateCcw className="size-4" />} onClick={() => drop(emptyDraft(s), true)}>{t('site.compose.reset')}</Button>
            </>
          )}
        </section>
      </div>
      <div role="status" className={`sticky z-20 h-0 lg:bottom-4 ${ready ? 'bottom-20' : 'bottom-4'}`}>
        {undo && (
          <div className="card absolute bottom-0 left-0 flex items-center gap-2 py-1.5 pl-5 pr-2 shadow-lg">
            <p className="text-sm">{t('site.compose.removed')}</p>
            <Button variant="ghost" icon={<Undo2 className="size-4" />} onClick={() => drop(undo, false)}>{t('site.compose.undo')}</Button>
          </div>
        )}
      </div>
      {ready && (
        <BottomBar label={t('site.compose.estimate')} value={total} small={!price}>
          <Button className="shrink-0" onClick={() => summary.current?.scrollIntoView({ block: 'start' })}>{t('site.compose.review')}</Button>
        </BottomBar>
      )}
    </article>
  )
}

const Line = ({ name, value, note }: { name: string; value?: string; note?: string }) => (
  <li className="flex items-baseline justify-between gap-3">
    <span className="min-w-0 wrap-anywhere text-ink-soft">
      {name}
      {note && <span className="block text-xs">{note}</span>}
    </span>
    {value && <span className="shrink-0 font-semibold tabular-nums">{value}</span>}
  </li>
)

function Choice({ name, note, value, on, radio, onChange }: { name: string; note?: string; value?: string; on: boolean; /** Name shared by the choices of which only one counts. */ radio?: string; onChange: () => void }) {
  return (
    <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 px-3.5 py-2 transition-colors ${on ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'}`}>
      <input type={radio ? 'radio' : 'checkbox'} name={radio} checked={on} onChange={onChange} className="size-4.5 shrink-0 accent-deep-purple" />
      <span className="min-w-0 flex-1 wrap-anywhere">
        <span className="block text-sm font-semibold">{name}</span>
        {note && <span className="block text-xs text-ink-soft">{note}</span>}
      </span>
      {value && <span className="shrink-0 text-sm font-semibold tabular-nums text-deep-purple">{value}</span>}
    </label>
  )
}

type Groups = ReturnType<typeof addonGroups>
function Addons({ groups, base, chosen, text: { t, euro }, onToggle }: { groups: Groups; base: number; chosen: UUID[]; text: SiteText; onToggle: (g: Groups[number], id: UUID) => void }) {
  return groups.map((g) => (
    <fieldset key={g.id} className="grid min-w-0 grid-cols-1 gap-2">
      <legend className="mb-2 text-sm font-semibold text-deep-purple">
        {g.title}
        {g.choice === 'single' && <span className="font-normal text-ink-soft"> · {t('site.addons.single')}</span>}
      </legend>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">{g.options.map((o) => {
        const value = o.pct === undefined ? (o.price > 0 ? `+${euro(o.price)}` : t('site.free')) : base > 0 ? `+${euro(Math.round(base * o.pct) / 100)}` : `+${o.pct}%`
        return <Choice key={o.id} name={o.name} note={o.subtitle} value={value} on={chosen.includes(o.id)} onChange={() => onToggle(g, o.id)} />
      })}</div>
    </fieldset>
  ))
}

/** A free change: ticked, then described with words and colours. */
function CustomRow({ name, note, max, value, t, onChange }: { name: string; note: string; max: number; value?: PickedCustom; t: SiteText['t']; onChange: (patch: Partial<PickedCustom> | null) => void }) {
  const colors = useRef<HTMLDivElement>(null)
  const addColor = () => {
    flushSync(() => onChange({ colors: [...(value?.colors ?? []), '#b9a8ea'] }))
    // Opens the picker at once: otherwise the starting colour could pass for a choice.
    ;[...(colors.current?.querySelectorAll<HTMLInputElement>('input[type=color]') ?? [])].at(-1)?.click()
  }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <Choice name={name} note={note} on={!!value} onChange={() => onChange(value ? null : {})} />
      {value && (
        <div className="grid grid-cols-1 gap-2 pl-3">
          <input className={FIELD} aria-label={`${name}: ${t('site.compose.how')}`} placeholder={t('site.compose.how')} maxLength={200} value={value.text} onChange={(e) => onChange({ text: e.target.value })} />
          <div ref={colors} className="flex flex-wrap items-center gap-2">
            {value.colors.map((c, i) => (
              <span key={i} className="inline-flex items-center rounded-full border border-line bg-surface pl-1.5">
                <input type="color" value={c} aria-label={t('site.compose.colorAria', { n: i + 1, name })} onChange={(e) => onChange({ colors: value.colors.map((x, j) => (j === i ? e.target.value : x)) })} className={SWATCH} />
                <button type="button" aria-label={t('site.compose.colorRemove', { n: i + 1 })} onClick={() => onChange({ colors: value.colors.filter((_, j) => j !== i) })} className="grid size-11 place-items-center rounded-full text-ink-soft hover:bg-lavender-light"><X className="size-4" /></button>
              </span>
            ))}
            {value.colors.length < max && (
              <Button variant="secondary" size="sm" className="min-h-11" icon={<Plus className="size-4" />} onClick={addColor}>{t('site.compose.color')}</Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Send({ service, draft, artist, waitlist, total, termsDate, accepted, onAccept, t }: { service: ShowcaseService; draft: RequestDraft; artist: ShowcaseData['artist']; waitlist: boolean; total: string; termsDate: string; accepted: boolean; onAccept: (v: boolean) => void; t: SiteText['t'] }) {
  const box = useRef<HTMLInputElement>(null)
  const [missing, setMissing] = useState(false)
  const [copied, setCopied] = useState<{ ok: boolean; body: string }>()
  const { name } = artist
  const body = requestText(service, draft, {
    hello: t(waitlist ? 'site.mail.helloWaitlist' : 'site.mail.hello', { name }),
    service: t('site.mail.service'), designs: t(service.designs.length ? 'site.mail.designs' : 'site.mail.pieces'), addons: t('site.mail.addons'), packages: t('site.mail.packages'),
    license: t('site.mail.license'), licenseName: t(`site.license.${draft.license}`), estimate: t('site.mail.estimate'), notes: t('site.mail.notes'), from: t('site.mail.from'), item: t('site.compose.item'),
    terms: artist.terms && accepted ? t('site.mail.terms', { date: termsDate }) : undefined,
  }, total)
  const [email] = contactEmails(artist)
  const subject = t('site.mail.subject', { service: service.name })
  const full = email ? mailto(email, subject, body) : ''
  const long = full.length > MAX_MAILTO
  /** Without the tick nothing is sent or copied: the page says what is missing. */
  const allowed = () => {
    if (!artist.terms || accepted) return true
    setMissing(true)
    box.current?.focus()
    return false
  }
  const copy = async () => setCopied({ ok: await copyText(body), body })
  // Whatever was copied before the last change no longer counts.
  const state = copied?.body === body ? copied : undefined
  let status: ReactNode = null
  if (state?.ok) status = t('site.compose.copied')
  else if (state) status = t('site.compose.copyFailed')
  return (
    <div className="grid gap-2">
      {artist.terms && (
        <div className={`rounded-xl border-2 px-3.5 py-1.5 ${missing && !accepted ? 'border-rose-ink' : 'border-line'}`}>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
            <input ref={box} type="checkbox" checked={accepted} aria-invalid={missing && !accepted} aria-describedby="terms-missing" onChange={(e) => onAccept(e.target.checked)} className="size-4.5 shrink-0 accent-deep-purple" />
            {t('site.terms.accept')}
          </label>
          <TermsLink terms={artist.terms} t={t} />
          <p id="terms-missing" role="alert" className="pb-1 text-xs font-semibold text-rose-ink empty:hidden">{missing && !accepted ? t('site.terms.missing') : ''}</p>
        </div>
      )}
      {email && (
        <>
          <a href={long ? mailto(email, subject, t('site.mail.paste')) : full} onClick={(e) => {
              if (!allowed()) e.preventDefault()
              else if (long) void copy()
            }} className={`${PILL} min-h-12 justify-center ${STRONG}`}>
            <Mail className="size-4 shrink-0" aria-hidden /> {t('site.compose.send')}
          </a>
          <p className="text-xs text-ink-soft">{t(long ? 'site.compose.send.long' : 'site.compose.send.hint')}</p>
        </>
      )}
      <Button size="lg" variant={email ? 'secondary' : 'primary'} icon={state?.ok ? <Check className="size-4" /> : <Copy className="size-4" />} onClick={() => allowed() && void copy()}>{state?.ok ? t('site.compose.copied') : t('site.compose.copy')}</Button>
      <p className="sr-only" role="status">{status}</p>
      {state && !state.ok && (
        <>
          <p className="text-xs font-semibold text-rose-ink">{t('site.compose.copyFailed')}</p>
          <textarea readOnly value={body} className={`${FIELD} min-h-40 text-sm`} onFocus={(e) => e.target.select()} />
        </>
      )}
      <p className="text-xs text-ink-soft">{t('site.compose.copy.hint', { name })}</p>
      {artist.links.length > 0 && <div className="flex flex-wrap gap-2"><Links data={artist.links} /></div>}
    </div>
  )
}

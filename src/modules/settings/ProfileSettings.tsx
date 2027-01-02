import { useMemo, useState } from 'react'
import { Plus, RotateCcw, Trash2, UserRound } from 'lucide-react'
import { browserTimeZone } from '@/db/settings'
import { DEFAULT_PRICING_RULES, type ArtistProfile, type PricingRules } from '@/db/types'
import { formatEUR, priceOrder } from '@/lib/pricing'
import { formatClock, listTimeZones, tzOffsetLabel } from '@/lib/time'
import { Button } from '@/ui/Button'
import { Combobox } from '@/ui/Combobox'
import { Checkbox, Field, Input, Textarea } from '@/ui/Field'
import { useT } from '@/i18n'
import { DragHandle } from '@/modules/catalog/parts'
import { useSortable } from '@/modules/catalog/useSortable'
import { ProfileImages } from './ProfileImages'
import { Section } from './Section'
import { validatePricing, validateProfile } from './profileLogic'

/* ---------------- Artist Profile ---------------- */

export function ArtistProfileSection({ value: p, onChange: setP }: { value: ArtistProfile; onChange: (p: ArtistProfile) => void }) {
  const { t } = useT()
  const zones = useMemo(() => {
    const now = new Date()
    return listTimeZones().map((tz) => {
      const off = tzOffsetLabel(tz, now)
      return { value: tz, label: `${tz.replace(/_/g, ' ')} (${off})`, keywords: `${tz} ${off}` }
    })
  }, [])

  const zoneOptions =
    !zones.some((z) => z.value === p.timezone)
      ? [{ value: p.timezone, label: `${p.timezone.replace(/_/g, ' ')} (${tzOffsetLabel(p.timezone)})`, keywords: p.timezone }, ...zones]
      : zones

  const errors = validateProfile(p)

  return (
    <Section
      icon={UserRound}
      title={t('settings.profile.title')}
      description={t('settings.profile.description')}
    >
      <div className="grid gap-4">
        <ProfileImages name={p.name} />
        <Field label={t('settings.profile.name')} error={errors.name}>
          <Input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Checkyart" />
        </Field>
        <div className="grid gap-1.5 text-sm">
          <span className="font-semibold text-ink">{t('settings.profile.timezone')}</span>
          <Combobox value={p.timezone} onChange={(tz) => setP({ ...p, timezone: tz })} options={zoneOptions} placeholder={t('settings.profile.timezoneSearch')} />
          <span className="text-xs text-ink-soft flex flex-wrap gap-x-3">
            <span>
              {t('settings.profile.timeThere')} <strong className="text-ink tabular-nums">{formatClock(p.timezone)}</strong>
            </span>
            {p.timezone !== browserTimeZone() && (
              <button type="button" className="text-deep-purple font-semibold underline" onClick={() => setP({ ...p, timezone: browserTimeZone() })}>
                {t('settings.profile.useDevice', { zone: browserTimeZone() })}
              </button>
            )}
          </span>
        </div>
        <Field label={t('settings.profile.bio')} hint={t('settings.profile.bioHint')}>
          <Textarea value={p.bio} onChange={(e) => setP({ ...p, bio: e.target.value })} maxLength={1000} />
        </Field>

        <Field label={t('settings.profile.email')} hint={t('settings.profile.emailHint')} error={errors.email}>
          <Input type="email" autoComplete="off" value={p.email ?? ''} placeholder="name@example.com" onChange={(e) => setP({ ...p, email: e.target.value || undefined })} />
        </Field>
        <Checkbox
          label={t('settings.profile.showTime')}
          description={t('settings.profile.showTimeHint')}
          checked={!!p.showLocalTime}
          onChange={(on) => setP({ ...p, showLocalTime: on || undefined })}
        />
        <LinksEditor links={p.links} errors={errors.links} onChange={(links) => setP({ ...p, links })} />
      </div>
    </Section>
  )
}

type Links = ArtistProfile['links']
let nextKey = 0
const newKey = () => `link-${nextKey++}`

/** Links have no id of their own: a key for each row keeps focus and dragging on the right one. */
function LinksEditor({ links, errors, onChange }: { links: Links; errors?: Record<number, string>; onChange: (links: Links) => void }) {
  const { t } = useT()
  const [stored, setKeys] = useState<string[]>([])
  const fresh = useMemo(() => links.map(newKey), [links.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const keys = stored.length === links.length ? stored : fresh
  const change = (nextLinks: Links, nextKeys: string[]) => {
    setKeys(nextKeys)
    onChange(nextLinks)
  }
  const edit = (i: number, patch: Partial<Links[number]>) => change(links.map((l, j) => (j === i ? { ...l, ...patch } : l)), keys)
  const sortable = useSortable(keys, (next) => change(next.map((k) => links[keys.indexOf(k)]), next))
  return (
    <div className="grid gap-2">
      <span className="text-sm font-semibold">{t('settings.profile.links')}</span>
      <p className="text-xs text-ink-soft">{t(links.length ? 'settings.profile.linksHint' : 'settings.profile.noLinks')}</p>
      <ul ref={sortable.containerRef} className="grid gap-2 empty:hidden">
        {links.map((l, i) => {
          const key = keys[i]
          return (
            <li key={key} ref={sortable.rowRef(key)} style={sortable.rowStyle(key)} className="flex items-center gap-1 rounded-2xl border border-line bg-surface p-2">
              <DragHandle label={t('catalog.services.reorder', { name: l.label || l.url })} active={sortable.draggingId === key} {...sortable.handleProps(key)} />
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <Input aria-label={t('settings.profile.labelAria')} value={l.label} placeholder="Twitch" onChange={(e) => edit(i, { label: e.target.value })} />
                <div>
                  <Input
                    aria-label="URL"
                    type="url"
                    inputMode="url"
                    value={l.url}
                    placeholder="https://…"
                    onChange={(e) => edit(i, { url: e.target.value })}
                    className={errors?.[i] ? 'border-rose-ink' : ''}
                  />
                  {errors?.[i] && <p className="mt-1 text-xs text-rose-ink">{errors[i]}</p>}
                </div>
              </div>
              <Button
                variant="ghost"
                className="size-11 shrink-0 px-0"
                aria-label={t('settings.profile.removeLink')}
                icon={<Trash2 className="size-4" />}
                onClick={() => change(links.filter((_, j) => j !== i), keys.filter((_, j) => j !== i))}
              />
            </li>
          )
        })}
      </ul>
      <Button variant="secondary" className="justify-self-start" icon={<Plus className="size-4" />} onClick={() => change([...links, { label: '', url: '' }], [...keys, newKey()])}>
        {t('settings.profile.addLink')}
      </Button>
    </div>
  )
}

/* ---------------- Pricing rules ---------------- */

function NumberField({
  label,
  value,
  suffix,
  hint,
  onChange,
}: {
  label: string
  value: number
  suffix: string
  hint?: string
  onChange: (n: number) => void
}) {
  return (
    <Field label={label} hint={hint}>
      <div className="relative">
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          step={suffix === '%' ? 5 : 1}
          value={Number.isFinite(value) ? value : ''}
          onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
          className="pr-10 tabular-nums"
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-soft pointer-events-none">{suffix}</span>
      </div>
    </Field>
  )
}

export function PricingRulesSection({ value: r, onChange: setR }: { value: PricingRules; onChange: (r: PricingRules) => void }) {
  const { t } = useT()
  const error = validatePricing(r)
  const example = error
    ? null
    : priceOrder({
        items: [{ id: 'x', code: '', name: '', notes: '', serviceName: '', assetType: 'emote', kind: 'custom', unitPrice: 100 }],
        commercial: true,
        privacy: { option: 'nda', notes: '' },
        rush: 'week',
        pricingRules: r,
      })

  return (
    <>
      <div className="grid sm:grid-cols-2 gap-4">
        <NumberField
          label={t('settings.pricing.commercial')}
          suffix="%"
          hint={t('settings.pricing.commercialHint')}
          value={r.commercialPct}
          onChange={(n) => setR({ ...r, commercialPct: n })}
        />
        <NumberField label={t('settings.pricing.nda')} suffix="€" hint={t('settings.pricing.ndaHint')} value={r.ndaFee} onChange={(n) => setR({ ...r, ndaFee: n })} />
        <NumberField
          label={t('settings.pricing.rushWeek')}
          suffix="%"
          value={r.rushPct.week}
          onChange={(n) => setR({ ...r, rushPct: { ...r.rushPct, week: n } })}
        />
        <NumberField
          label={t('settings.pricing.rushExpress')}
          suffix="%"
          value={r.rushPct.express}
          onChange={(n) => setR({ ...r, rushPct: { ...r.rushPct, express: n } })}
        />
      </div>
      {error && <p className="text-xs text-rose-ink mt-3">{error}</p>}

      <div className="mt-4 rounded-2xl bg-canvas p-4 text-xs text-ink-soft">
        <p>
          {t('settings.pricing.rushNoteBefore')} <strong className="text-ink">{t('settings.pricing.rushBase')}</strong>
          {t('settings.pricing.rushNoteAfter')}
        </p>
        {example && (
          <p className="mt-1.5 tabular-nums">
            {t('settings.pricing.example', {
              base: formatEUR(example.base),
              commercial: formatEUR(example.commercial),
              nda: formatEUR(example.privacy),
              rush: formatEUR(example.rush),
            })}{' '}
            = <strong className="text-ink">{formatEUR(example.computed)}</strong>
          </p>
        )}
      </div>

      {JSON.stringify(r) !== JSON.stringify(DEFAULT_PRICING_RULES) && (
        <Button variant="ghost" className="mt-3" icon={<RotateCcw className="size-4" />} onClick={() => setR(DEFAULT_PRICING_RULES)}>
          {t('settings.pricing.reset')}
        </Button>
      )}
    </>
  )
}

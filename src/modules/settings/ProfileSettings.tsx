import { useEffect, useMemo, useState } from 'react'
import { BadgeEuro, Plus, Trash2, UserRound } from 'lucide-react'
import { getArtistProfile, getPricingRules, setArtistProfile, setPricingRules, browserTimeZone } from '@/db/settings'
import { DEFAULT_PRICING_RULES, type ArtistProfile, type PricingRules } from '@/db/types'
import { formatEUR, priceOrder } from '@/lib/pricing'
import { formatClock, listTimeZones, tzOffsetLabel } from '@/lib/time'
import { Button } from '@/ui/Button'
import { Combobox } from '@/ui/Combobox'
import { Field, Input, Textarea } from '@/ui/Field'
import { useToast } from '@/ui/Toast'
import { useT } from '@/i18n'
import { Section } from './Section'
import { cleanLinks, validatePricing, validateProfile } from './profileLogic'

/* ---------------- Artist Profile ---------------- */

export function ArtistProfileSection() {
  const { t } = useT()
  const toast = useToast()
  const [saved, setSaved] = useState<ArtistProfile | null>(null)
  const [p, setP] = useState<ArtistProfile | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    getArtistProfile().then((v) => {
      setSaved(v)
      setP(v)
    })
  }, [])

  const zones = useMemo(() => {
    const now = new Date()
    return listTimeZones().map((tz) => {
      const off = tzOffsetLabel(tz, now)
      return { value: tz, label: `${tz.replace(/_/g, ' ')} (${off})`, keywords: `${tz} ${off}` }
    })
  }, [])

  const zoneOptions =
    p && !zones.some((z) => z.value === p.timezone)
      ? [{ value: p.timezone, label: `${p.timezone.replace(/_/g, ' ')} (${tzOffsetLabel(p.timezone)})`, keywords: p.timezone }, ...zones]
      : zones

  if (!p || !saved) return <Section icon={UserRound} title={t('settings.profile.title')}><p className="text-sm text-ink-soft">{t('common.loading')}</p></Section>

  const errors = validateProfile(p)
  const dirty = JSON.stringify(p) !== JSON.stringify(saved)
  const setLink = (i: number, patch: Partial<ArtistProfile['links'][number]>) =>
    setP({ ...p, links: p.links.map((l, j) => (j === i ? { ...l, ...patch } : l)) })

  async function save() {
    if (!p || Object.keys(errors).length) return toast(t('settings.profile.checkFields'), 'error')
    setSaving(true)
    try {
      // Studio status is edited from the top bar: keep the latest stored value.
      const { studioStatus } = await getArtistProfile()
      const value = { ...p, name: p.name.trim(), bio: p.bio.trim(), links: cleanLinks(p.links), studioStatus }
      await setArtistProfile(value)
      setSaved(value)
      setP(value)
      toast(t('settings.profile.saved'))
    } catch (e) {
      toast(t('settings.profile.saveFailed', { message: (e as Error).message }), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section
      icon={UserRound}
      title={t('settings.profile.title')}
      description={t('settings.profile.description')}
    >
      <div className="grid gap-4">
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

        <div className="grid gap-2">
          <span className="text-sm font-semibold">{t('settings.profile.links')}</span>
          {p.links.length === 0 && <p className="text-xs text-ink-soft">{t('settings.profile.noLinks')}</p>}
          {p.links.map((l, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2 items-start">
              <Input aria-label={t('settings.profile.labelAria')} value={l.label} placeholder="Twitch" onChange={(e) => setLink(i, { label: e.target.value })} />
              <div>
                <Input
                  aria-label="URL"
                  type="url"
                  inputMode="url"
                  value={l.url}
                  placeholder="https://…"
                  onChange={(e) => setLink(i, { url: e.target.value })}
                  className={errors.links?.[i] ? 'border-rose-ink' : ''}
                />
                {errors.links?.[i] && <p className="text-xs text-rose-ink mt-1">{errors.links[i]}</p>}
              </div>
              <Button
                variant="ghost"
                className="size-11 px-0"
                aria-label={t('settings.profile.removeLink')}
                icon={<Trash2 className="size-4" />}
                onClick={() => setP({ ...p, links: p.links.filter((_, j) => j !== i) })}
              />
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            className="justify-self-start h-11"
            icon={<Plus className="size-4" />}
            onClick={() => setP({ ...p, links: [...p.links, { label: '', url: '' }] })}
          >
            {t('settings.profile.addLink')}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button onClick={save} disabled={!dirty || saving}>
            {saving ? t('settings.profile.saving') : t('settings.profile.save')}
          </Button>
          {dirty && (
            <>
              <span className="text-xs text-butter-ink font-semibold">{t('settings.profile.unsaved')}</span>
              <Button variant="ghost" size="sm" onClick={() => setP(saved)}>
                {t('common.cancel')}
              </Button>
            </>
          )}
        </div>
      </div>
    </Section>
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

export function PricingRulesSection() {
  const { t } = useT()
  const toast = useToast()
  const [saved, setSaved] = useState<PricingRules | null>(null)
  const [r, setR] = useState<PricingRules | null>(null)

  useEffect(() => {
    getPricingRules().then((v) => {
      setSaved(v)
      setR(v)
    })
  }, [])

  if (!r || !saved) return <Section icon={BadgeEuro} title={t('settings.pricing.title')}><p className="text-sm text-ink-soft">{t('common.loading')}</p></Section>

  const error = validatePricing(r)
  const dirty = JSON.stringify(r) !== JSON.stringify(saved)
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
    <Section
      icon={BadgeEuro}
      title={t('settings.pricing.title')}
      description={t('settings.pricing.description')}
    >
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

      <div className="flex flex-wrap items-center gap-3 mt-4">
        <Button
          disabled={!dirty || !!error}
          onClick={async () => {
            await setPricingRules(r)
            setSaved(r)
            toast(t('settings.pricing.saved'))
          }}
        >
          {t('settings.pricing.save')}
        </Button>
        {dirty && (
          <Button variant="ghost" size="sm" onClick={() => setR(saved)}>
            {t('common.cancel')}
          </Button>
        )}
        {JSON.stringify(r) !== JSON.stringify(DEFAULT_PRICING_RULES) && (
          <Button variant="ghost" size="sm" onClick={() => setR(DEFAULT_PRICING_RULES)}>
            {t('settings.pricing.reset')}
          </Button>
        )}
      </div>
    </Section>
  )
}

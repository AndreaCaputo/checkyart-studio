/** Pure validation for Settings → Artist Profile / Pricing Rules. */
import { ASSET_PREFIX_RE } from '@/db/codes'
import type { AboutSection, ArtistProfile, CodePrefixes, PricingRules, Service } from '@/db/types'
import { t } from '@/i18n'
import { emailsIn } from '@/lib/showcase'

export function isValidUrl(raw: string): boolean {
  const s = raw.trim()
  if (!s) return false
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.')
  } catch {
    return false
  }
}

/** Adds https:// when missing, trims, drops fully empty rows. */
export function cleanLinks(links: ArtistProfile['links']): ArtistProfile['links'] {
  return links
    .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
    .filter((l) => l.label || l.url)
    .map((l) => ({ label: l.label || hostOf(l.url), url: /^https?:\/\//i.test(l.url) ? l.url : `https://${l.url}` }))
}

/** Undefined, never an empty list: nothing written = nothing stored. */
export function cleanSections(sections: AboutSection[] | undefined): AboutSection[] | undefined {
  const kept = (sections ?? []).map((x) => ({ title: x.title.trim(), text: x.text.trim() })).filter((x) => x.title || x.text)
  return kept.length ? kept : undefined
}

function hostOf(url: string) {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function validateProfile(p: ArtistProfile): { name?: string; email?: string; links?: Record<number, string> } {
  const out: { name?: string; email?: string; links?: Record<number, string> } = {}
  if (!p.name.trim()) out.name = t('settings.validation.nameRequired')
  const email = p.email?.trim()
  if (email && emailsIn(email)[0] !== email) out.email = t('settings.validation.invalidEmail')
  const links: Record<number, string> = {}
  p.links.forEach((l, i) => {
    if (!l.label.trim() && !l.url.trim()) return // empty row, dropped on save
    if (!isValidUrl(l.url)) links[i] = t('settings.validation.invalidUrl')
  })
  if (Object.keys(links).length) out.links = links
  return out
}

export function validatePricing(r: PricingRules): string | null {
  const vals = [r.commercialPct, r.ndaFee, r.rushPct.week, r.rushPct.express]
  if (vals.some((v) => !Number.isFinite(v))) return t('settings.validation.fillAll')
  if (vals.some((v) => v < 0)) return t('settings.validation.negative')
  if (vals.some((v) => v > 10_000)) return t('settings.validation.tooHigh')
  return null
}

/** Prefixes in Settings. The one of assets without a service makes real asset codes, so it follows their rules. */
export function validateCodes(p: CodePrefixes, services: Pick<Service, 'prefix' | 'status' | 'name'>[]): string | null {
  const own = [p.catalog.custom, p.catalog.badge]
  if ([p.client, p.order, p.template, p.service, ...own].some((x) => !x)) return t('settings.codes.emptyPrefix')
  for (const x of own) {
    if (!ASSET_PREFIX_RE.test(x)) return t('settings.codes.invalidPrefix', { prefix: x })
    const clash = services.find((s) => s.status !== 'archived' && s.prefix === x)
    if (clash) return t('settings.codes.clash', { prefix: x, name: clash.name })
  }
  return null
}

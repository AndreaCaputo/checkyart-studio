/**
 * What the public site shows. Pure: no database, no translations.
 * Same rule as `publicPortfolio`: fields are copied one by one, never spread, so anything
 * added to the internal records stays private until someone lists it here on purpose.
 * Never here: notes, clients, commissions, original file names, deliverable files.
 */
import type {
  AboutSection, ArtistProfile, AssetType, CatalogItem, DeliveryTime, LicenseKey, PortfolioWork, PricingRules, Service, ServiceCategory, ServiceStatus, ServiceTimer, StudioStatus, UUID,
} from '@/db/types'
import { publicPortfolio, type PublicPortfolio } from './publicPortfolio'
import { licensesOf } from './serviceOptions'
import { effectiveStatus } from './serviceStatus'

export type Strength = 'light' | 'medium' | 'strong'
export const STRENGTHS: Strength[] = ['light', 'medium', 'strong']
export interface Watermark {
  text: string
  strength: Strength
}
/** Longest side of each published copy: never the size of the stored file. */
export const COPY_SIDE = { s: 600, m: 900, l: 1400 } as const
export type CopySize = keyof typeof COPY_SIDE
/** Profile photo and banner: resized too, but without the signature across them. */
export const PLAIN_SIDE = { avatar: 512, banner: 1920 } as const
export type PlainSize = keyof typeof PLAIN_SIDE
/** Drawing on a transparent background for the chat preview. Small on purpose: emotes are sold at 112 px. */
export const CHAT_SIDE = 56
type ImageSize = CopySize | PlainSize | 'chat'
export const isPlain = (size: ImageSize): size is PlainSize => size in PLAIN_SIDE

export interface ShowcaseWork {
  id: UUID
  title: string
  description: string
  tags: string[]
  date?: string
  image: string
  thumb: string
}
export interface ShowcaseDesign {
  id: UUID
  name: string
  /** Only when it differs from the price of the service. */
  price?: number
  image: string
  /** Only for emotes: see CHAT_SIDE. */
  chat?: string
}
export interface ShowcaseService {
  id: UUID
  name: string
  description: string
  category: string
  assetType: AssetType
  price?: number
  status: ServiceStatus
  timer?: ServiceTimer
  whenFull?: 'waitlist' | 'closed'
  slots?: { total: number; free: number }
  deliveryTime?: DeliveryTime
  revisionsIncluded?: number
  cover?: string
  designs: ShowcaseDesign[]
  addons: { id: UUID; title: string; subtitle: string; choice: 'single' | 'multiple'; options: { id: UUID; name: string; subtitle: string; price: number; pct?: number; designIds: UUID[] }[] }[]
  customizables: { id: UUID; name: string; note: string; maxColors?: number; designIds: UUID[] }[]
  packages: { id: UUID; name: string; description: string; price: number; included: boolean }[]
  licenses: { key: LicenseKey; pct: number; fee?: number }[]
  discounts: { minQty: number; type: 'pct' | 'amount'; value: number }[]
}
export interface ShowcaseData {
  version: 1
  updatedAt: string
  artist: PublicPortfolio['artist'] & { avatar?: string; banner?: { image: string; y: number }; about?: { sections: AboutSection[]; image?: string }; terms?: AboutSection[] }
  works: ShowcaseWork[]
  services: ShowcaseService[]
}

export interface ShowcaseSource {
  profile: ArtistProfile
  works: readonly PortfolioWork[]
  services: readonly Service[]
  categories: readonly ServiceCategory[]
  items: readonly CatalogItem[]
  rules: PricingRules
  /** Free slots by service, already counted from the commissions. */
  free: ReadonlyMap<UUID, number | undefined>
  /** Services the artist chose to publish. */
  serviceIds: readonly UUID[]
  watermark: Watermark
}
export interface ShowcaseImage {
  fileId: UUID
  size: ImageSize
}

/** Raise when the drawing of the watermark changes: every copy is then published again. */
const RENDER_VERSION = 1

/** Short non-secret fingerprint (FNV-1a), used in names and to spot changes. */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}

export const canPublish = (s: Pick<Service, 'status'>) => s.status !== 'draft' && s.status !== 'archived'

/** The public data plus the images to draw, by path. A path changes only when its picture does. */
export function buildShowcase(src: ShowcaseSource, now: Date = new Date()): { data: ShowcaseData; images: Map<string, ShowcaseImage> } {
  const images = new Map<string, ShowcaseImage>()
  const look = fingerprint(`${RENDER_VERSION}|${src.watermark.text}|${src.watermark.strength}`)
  const copy = (fileId: UUID, size: CopySize) => {
    const path = `data/img/${fileId}-${look}-${size}.jpg`
    images.set(path, { fileId, size })
    return path
  }
  const plain = (fileId: UUID, size: PlainSize) => {
    const path = `data/img/${fileId}-${RENDER_VERSION}-${size}.jpg`
    images.set(path, { fileId, size })
    return path
  }
  const { avatarFileId, bannerFileId, bannerY = 50, aboutFileId } = src.profile
  const chat = (fileId: UUID) => {
    const path = `data/img/${fileId}-${look}-chat.png`
    images.set(path, { fileId, size: 'chat' })
    return path
  }
  const written = (sections: AboutSection[] = []) => sections.map((x) => ({ title: x.title.trim(), text: x.text.trim() })).filter((x) => x.text)
  const about = written(src.profile.about)
  const terms = written(src.profile.terms)
  const folio = publicPortfolio(src.works, src.profile)
  const itemById = new Map(src.items.map((i) => [i.id, i]))
  const categories = new Map(src.categories.map((c) => [c.id, c]))
  const order = (s: Service) => categories.get(s.categoryId)?.sortOrder ?? 999

  const services = src.services
    .filter((s) => src.serviceIds.includes(s.id) && canPublish(s))
    .sort((a, b) => order(a) - order(b) || a.sortOrder - b.sortOrder)
    .map((s): ShowcaseService => {
      const designs = s.catalogItemIds
        .map((id) => itemById.get(id))
        .flatMap((i) => (i?.imageFileId && i.status === 'active' ? [{ id: i.id, name: i.name, price: i.price !== undefined && i.price !== s.price ? i.price : undefined, image: copy(i.imageFileId, 's'), ...(s.assetType === 'emote' && { chat: chat(i.imageFileId) }) }] : []))
      const shown = new Set(designs.map((d) => d.id))
      // An option tied only to designs that are not published must not look valid for all of them.
      const linked = <T extends { assetIds: UUID[] }>(x: T) => !x.assetIds.length || x.assetIds.some((id) => shown.has(id))
      const only = (ids: UUID[]) => ids.filter((id) => shown.has(id))
      const free = src.free.get(s.id)
      return {
        id: s.id,
        name: s.name,
        description: s.description,
        category: categories.get(s.categoryId)?.name ?? '',
        assetType: s.assetType,
        price: s.price,
        status: s.status,
        timer: s.timer && { tz: s.timer.tz, start: s.timer.start, startStatus: s.timer.startStatus, end: s.timer.end, endStatus: s.timer.endStatus },
        whenFull: s.whenFull,
        slots: s.slots !== undefined ? { total: s.slots, free: free ?? s.slots } : undefined,
        deliveryTime: s.deliveryTime,
        revisionsIncluded: s.revisionsIncluded,
        cover: s.coverFileId ? copy(s.coverFileId, 'm') : undefined,
        designs,
        addons: (s.addonGroups ?? [])
          .map((g) => ({
            id: g.id,
            title: g.title,
            subtitle: g.subtitle,
            choice: g.choice,
            options: g.options.filter(linked).map((o) => ({ id: o.id, name: o.name, subtitle: o.subtitle, price: o.price, pct: o.pct, designIds: only(o.assetIds) })),
          }))
          .filter((g) => g.options.length > 0),
        customizables: (s.customizables ?? []).filter(linked).map((c) => ({ id: c.id, name: c.name, note: c.note, maxColors: c.maxColors, designIds: only(c.assetIds) })),
        packages: (s.packages ?? []).map((p) => ({ id: p.id, name: p.name, description: p.description, price: p.price, included: p.included })),
        licenses: licensesOf(s, src.rules).filter((l) => l.enabled).map((l) => ({ key: l.key, pct: l.pct, fee: l.fee })),
        discounts: (s.quantityDiscounts ?? []).map((d) => ({ minQty: d.minQty, type: d.type, value: d.value })),
      }
    })

  return {
    data: {
      version: 1,
      updatedAt: now.toISOString(),
      artist: {
        ...folio.artist,
        ...(avatarFileId && { avatar: plain(avatarFileId, 'avatar') }),
        ...(bannerFileId && { banner: { image: plain(bannerFileId, 'banner'), y: bannerY } }),
        // Without a text there is no page. Its picture is signed like the works.
        ...(about.length > 0 && { about: { sections: about, ...(aboutFileId && { image: copy(aboutFileId, 'l') }) } }),
        ...(terms.length > 0 && { terms }),
      },
      works: folio.works.map((w) => ({
        id: w.id, title: w.title, description: w.description, tags: w.tags, date: w.date, image: copy(w.fileId, 'l'), thumb: copy(w.thumbFileId, 's'),
      })),
      services,
    },
    images,
  }
}

/** Splits a text around its email addresses: the odd pieces are the addresses. */
export const splitEmails = (text: string) => text.split(/([\w.+-]+@[a-z\d-]+(?:\.[a-z\d-]+)+)/i)

/** The price to show as "from"; undefined when the artist published none. */
export const lowestPrice = (s: ShowcaseService): number | undefined => {
  const prices = (s.designs.length ? s.designs.map((d) => d.price ?? s.price) : [s.price]).filter((p) => p !== undefined)
  return prices.length ? Math.min(...prices) : undefined
}

export const emailsIn = (text: string): string[] => [...new Set(splitEmails(text).filter((_, i) => i % 2))]

/** Where clients write: the address of the profile, or those still written in the bio. */
export const contactEmails = ({ email, bio }: Pick<ShowcaseData['artist'], 'email' | 'bio'>): string[] => (email ? [email] : emailsIn(bio))

/** Address of the public site. Also written in vetrina.html, for the card of shared links. */
export const SITE_URL = 'https://checkyart.pages.dev'

/** Same content = same text, whenever it was built. */
export const contentKey = (d: ShowcaseData) => fingerprint(JSON.stringify({ ...d, updatedAt: '' }))

/** Status a visitor sees now: timer and slots first, then the studio, which can only close further. */
export function publicStatus(s: ShowcaseService, studio: StudioStatus, now: Date = new Date()): StudioStatus {
  const own = effectiveStatus(s, { full: s.slots?.free === 0 }, now).status
  const status = own === 'open' || own === 'waitlist' ? own : 'closed'
  const rank: StudioStatus[] = ['open', 'waitlist', 'closed']
  return rank[Math.max(rank.indexOf(status), rank.indexOf(studio))]
}

import { t } from '@/i18n'
/**
 * Typed data access for every entity. UIs should use these instead of raw `db.*`
 * writes, so codes, timestamps and relations stay consistent.
 * Reads for live UIs: use `useLiveQuery(() => db.table...)` directly.
 */
import { db } from './db'
import { getCodePrefixes, nextAssetCode, nextCode, validatePrefix, PREFIX_RE } from './codes'
import { newRecord, nowISO, touch, uuid } from './records'
import { deleteFiles } from './files'
import { getArtistProfile, patchArtistProfile } from './settings'
import { localTimeIn } from '@/lib/queue'
import { paymentsOnStatus } from '@/lib/payments'
import {
  DEFAULT_CODE_PREFIXES,
  DEFAULT_PRICING_RULES,
  FINISHED_STATUSES,
  type BaseRecord,
  type CatalogItem,
  type Client,
  type PricingRules,
  type ServiceCategory,
} from './types'
import type {
  CodePrefixes,
  Order,
  OrderStatus,
  OrderPhase,
  PaletteColor,
  Payment,
  PortfolioWork,
  Preset,
  SavedPalette,
  Service,
  SliceSet,
  StoredFile,
  Template,
  UUID,
} from './types'

type NewData<T extends BaseRecord> = Omit<T, keyof BaseRecord | 'code'>
type Patch<T extends BaseRecord> = Partial<Omit<T, keyof BaseRecord>>

/* ---------------- File references ---------------- */

const packageFileIds = (list: { files: { fileId: UUID }[] }[] | undefined): UUID[] => (list ?? []).flatMap((p) => p.files.map((f) => f.fileId))
const orderPackageFileIds = (o: Pick<Order, 'serviceSelections'>): UUID[] =>
  (o.serviceSelections ?? []).flatMap((x) => packageFileIds(x.packages))

/** True when any record still points at this file (so it must not be deleted). */
export async function isFileReferenced(fileId: UUID, ignore: { catalogItemId?: UUID; serviceId?: UUID } = {}) {
  if (await db.catalogItems.filter((i) => i.imageFileId === fileId && i.id !== ignore.catalogItemId).count()) return true
  if (await db.services.filter((s) => s.coverFileId === fileId && s.id !== ignore.serviceId).count()) return true
  if (await db.templates.filter((t) => t.pngFileId === fileId || t.cells.some((c) => c.baseImageFileId === fileId)).count())
    return true
  if (await db.services.filter((s) => s.id !== ignore.serviceId && packageFileIds(s.packages).includes(fileId)).count()) return true
  if (
    await db.orders
      .filter((o) => o.referenceFileIds.includes(fileId) || o.generatedFileIds.includes(fileId) || orderPackageFileIds(o).includes(fileId))
      .count()
  )
    return true
  if (await db.portfolio.filter((w) => w.fileId === fileId || w.thumbFileId === fileId).count()) return true
  if (await db.sliceSets.filter((x) => x.sourceFileId === fileId || x.items.some((i) => i.fileId === fileId)).count())
    return true
  const { avatarFileId, bannerFileId, aboutFileId } = await getArtistProfile()
  return [avatarFileId, bannerFileId, aboutFileId].includes(fileId)
}

export async function deleteIfUnreferenced(fileId: UUID | undefined, ignore: { catalogItemId?: UUID; serviceId?: UUID } = {}) {
  if (fileId && !(await isFileReferenced(fileId, ignore))) await deleteFiles([fileId])
}

/* ---------------- Clients ---------------- */

export type NewClientData = Pick<Client, 'name'> & Partial<Pick<Client, 'links' | 'discord' | 'email' | 'notes' | 'archived'>>

export const clientsRepo = {
  async create(data: NewClientData): Promise<Client> {
    const rec: Client = newRecord({
      name: data.name.trim(),
      links: data.links ?? { other: [] },
      discord: data.discord,
      email: data.email,
      notes: data.notes ?? '',
      archived: data.archived ?? false,
      code: await nextCode('client'),
    })
    await db.clients.add(rec)
    return rec
  },
  orderCount: (clientId: UUID) => db.orders.where('clientId').equals(clientId).count(),
  /**
   * Permanently delete a client. With orders, refuses unless `withOrders` is set:
   * then its orders (and their reference images) are deleted too; templates and
   * slice sets of those orders are kept but unlinked.
   */
  async remove(id: UUID, opts: { withOrders?: boolean } = {}) {
    const orders = await db.orders.where('clientId').equals(id).toArray()
    if (orders.length && !opts.withOrders)
      throw new Error(t('data.repos.clientHasOrders'))
    const orderIds = new Set(orders.map((o) => o.id))
    await db.transaction('rw', [db.clients, db.orders, db.templates, db.sliceSets, db.palettes], async () => {
      await db.templates.filter((t) => !!t.orderId && orderIds.has(t.orderId)).modify({ orderId: undefined })
      await db.sliceSets.filter((x) => !!x.orderId && orderIds.has(x.orderId)).modify({ orderId: undefined })
      await db.orders.bulkDelete([...orderIds])
      await db.palettes.where('clientId').equals(id).delete()
      await db.clients.delete(id)
    })
    for (const o of orders) for (const f of [...o.referenceFileIds, ...orderPackageFileIds(o)]) await deleteIfUnreferenced(f)
  },
  update: (id: UUID, patch: Patch<Client>) => db.clients.update(id, touch(patch)),
  setArchived: (id: UUID, archived: boolean) => db.clients.update(id, touch({ archived })),
  get: (id: UUID) => db.clients.get(id),
  /** All palette colors used across a client's orders, newest order first. */
  async paletteHistory(clientId: UUID): Promise<{ order: Order; colors: PaletteColor[] }[]> {
    const orders = await db.orders.where('clientId').equals(clientId).reverse().sortBy('createdAt')
    return orders.filter((o) => o.palette.length).map((o) => ({ order: o, colors: o.palette }))
  },
}

/* ---------------- Portfolio ---------------- */

/** Images ready to store: a copy for the screen and a small one for grids. */
export interface PortfolioImages {
  name: string
  display: { blob: Blob; width: number; height: number }
  thumb: { blob: Blob; width: number; height: number }
}
const portfolioFile = (name: string, x: PortfolioImages['display']): StoredFile =>
  newRecord({ kind: 'portfolio' as const, name, mime: x.blob.type, size: x.blob.size, width: x.width, height: x.height, blob: x.blob })

export const portfolioRepo = {
  /** First free position before the current works, leaving room for `n` new ones in order. */
  async frontPosition(n = 1): Promise<number> {
    return ((await db.portfolio.orderBy('sortOrder').first())?.sortOrder ?? n) - n
  },
  /** Record and images are saved together: a full disk leaves nothing behind. */
  async create(
    data: Pick<PortfolioWork, 'title'> & Partial<Pick<PortfolioWork, 'description' | 'tags' | 'date' | 'visible' | 'sortOrder'>>,
    images: PortfolioImages,
  ): Promise<PortfolioWork> {
    const files = [portfolioFile(images.name, images.display), portfolioFile(images.name, images.thumb)]
    const sortOrder = data.sortOrder ?? (await portfolioRepo.frontPosition())
    const rec: PortfolioWork = newRecord({
      title: data.title,
      description: data.description ?? '',
      tags: data.tags ?? [],
      date: data.date,
      visible: data.visible ?? true,
      sortOrder,
      fileId: files[0].id,
      thumbFileId: files[1].id,
    })
    await db.transaction('rw', db.portfolio, db.files, async () => {
      await db.files.bulkAdd(files)
      await db.portfolio.add(rec)
    })
    return rec
  },
  /** Save the details and, when given, swap the image in the same step. */
  async update(id: UUID, patch: Partial<Pick<PortfolioWork, 'title' | 'description' | 'tags' | 'date' | 'visible'>>, images?: PortfolioImages) {
    const old = await db.portfolio.get(id)
    if (!old) return
    if (!images) {
      await db.portfolio.update(id, touch(patch))
      return
    }
    const files = [portfolioFile(images.name, images.display), portfolioFile(images.name, images.thumb)]
    await db.transaction('rw', db.portfolio, db.files, async () => {
      await db.files.bulkAdd(files)
      await db.portfolio.update(id, touch({ ...patch, fileId: files[0].id, thumbFileId: files[1].id }))
    })
    for (const f of [old.fileId, old.thumbFileId]) await deleteIfUnreferenced(f)
  },
  async reorder(orderedIds: UUID[]) {
    await db.transaction('rw', db.portfolio, async () => {
      for (const [i, id] of orderedIds.entries()) await db.portfolio.update(id, touch({ sortOrder: i }))
    })
  },
  async remove(id: UUID) {
    const w = await db.portfolio.get(id)
    if (!w) return
    await db.portfolio.delete(id)
    for (const f of [w.fileId, w.thumbFileId]) await deleteIfUnreferenced(f)
  },
}

/* ---------------- Profile pictures ---------------- */

export type ProfileImage = 'avatarFileId' | 'bannerFileId' | 'aboutFileId'
/** Saved at once, outside the "Save changes" of Settings. Without an image, the picture is removed. */
export async function setProfileImage(field: ProfileImage, image?: { name: string; blob: Blob; width: number; height: number }) {
  const file = image && portfolioFile(image.name, image)
  const old = await db.transaction('rw', db.settings, db.files, async () => {
    const before = (await getArtistProfile())[field]
    if (file) await db.files.add(file)
    await patchArtistProfile({ [field]: file?.id, ...(field === 'bannerFileId' ? { bannerY: undefined } : {}) })
    return before
  })
  await deleteIfUnreferenced(old)
}

/* ---------------- Categories ---------------- */

export const categoriesRepo = {
  async create(data: Pick<ServiceCategory, 'name' | 'kind'>) {
    const last = await db.categories.orderBy('sortOrder').last()
    const rec: ServiceCategory = newRecord({ ...data, archived: false, sortOrder: (last?.sortOrder ?? -1) + 1 })
    await db.categories.add(rec)
    return rec
  },
  update: (id: UUID, patch: Partial<Pick<ServiceCategory, 'name' | 'kind' | 'archived'>>) =>
    db.categories.update(id, touch(patch)),
  async reorder(orderedIds: UUID[]) {
    await db.transaction('rw', db.categories, async () => {
      for (const [i, id] of orderedIds.entries()) await db.categories.update(id, { sortOrder: i })
    })
  },
  /** Only empty categories can be deleted; others should be archived. */
  async remove(id: UUID) {
    if (await db.services.where('categoryId').equals(id).count())
      throw new Error(t('data.repos.categoryHasServices'))
    await db.categories.delete(id)
  },
}

/* ---------------- Catalog (assets) ---------------- */

export type NewAssetData = Pick<CatalogItem, 'name' | 'assetType'> &
  Partial<Pick<CatalogItem, 'description' | 'notes' | 'price' | 'tags' | 'status' | 'imageFileId'>>

/** Default prefix for an asset created outside any service. */
export const fallbackAssetPrefix = (
  assetType: CatalogItem['assetType'],
  prefixes: Pick<CodePrefixes, 'catalog'> = DEFAULT_CODE_PREFIXES,
) => (assetType === 'badge' ? prefixes.catalog.badge : prefixes.catalog.custom)

export const catalogRepo = {
  /**
   * Create an asset. Its code uses `prefix` (normally the prefix of the service it is
   * created in) and is reserved only now, at save time. `serviceIds` links it at once.
   */
  async create(data: NewAssetData, opts: { prefix?: string; serviceIds?: UUID[] } = {}) {
    let prefix = opts.prefix
    if (!prefix && opts.serviceIds?.length) prefix = (await db.services.get(opts.serviceIds[0]))?.prefix
    prefix ??= fallbackAssetPrefix(data.assetType, await getCodePrefixes())
    const rec: CatalogItem = newRecord({
      description: '',
      notes: '',
      tags: [],
      status: 'active' as const,
      ...data,
      code: await nextAssetCode(prefix),
    })
    await db.catalogItems.add(rec)
    if (opts.serviceIds?.length) await catalogRepo.setServices(rec.id, opts.serviceIds)
    return rec
  },
  update: (id: UUID, patch: Patch<Omit<CatalogItem, 'code'>>) => db.catalogItems.update(id, touch(patch)),
  setArchived: (id: UUID, archived: boolean) =>
    db.catalogItems.update(id, touch({ status: archived ? 'archived' : 'active' } as const)),
  get: (id: UUID) => db.catalogItems.get(id),
  /** Services that contain this asset, in their display order. */
  async servicesOf(id: UUID): Promise<Service[]> {
    const all = await db.services.toArray()
    return all.filter((s) => s.catalogItemIds.includes(id)).sort((a, b) => a.sortOrder - b.sortOrder)
  },
  /**
   * Set exactly which services contain this asset (move = replace the list).
   * The asset code never changes.
   */
  async setServices(id: UUID, serviceIds: UUID[]) {
    const want = new Set(serviceIds)
    await db.transaction('rw', db.services, async () => {
      for (const s of await db.services.toArray()) {
        const has = s.catalogItemIds.includes(id)
        if (want.has(s.id) && !has) await db.services.update(s.id, touch({ catalogItemIds: [...s.catalogItemIds, id] }))
        if (!want.has(s.id) && has)
          await db.services.update(s.id, touch({ catalogItemIds: s.catalogItemIds.filter((x) => x !== id) }))
      }
    })
  },
  /** Swap the image; the old one is deleted if nothing else uses it. */
  async replaceImage(id: UUID, fileId: UUID | undefined) {
    const item = await db.catalogItems.get(id)
    if (!item) return
    await db.catalogItems.update(id, touch({ imageFileId: fileId }))
    if (item.imageFileId && item.imageFileId !== fileId) await deleteIfUnreferenced(item.imageFileId)
  },
  /**
   * Permanently delete an asset. Orders keep their snapshot (code + name); the code
   * is never reissued because counters only grow. The image is kept if still used.
   */
  async remove(id: UUID) {
    const item = await db.catalogItems.get(id)
    if (!item) return
    await catalogRepo.setServices(id, [])
    await db.catalogItems.delete(id)
    await deleteIfUnreferenced(item.imageFileId)
  },
  /** Assets whose image has exactly this content hash. */
  async withImageHash(hash: string): Promise<CatalogItem[]> {
    const files = await db.files.where('hash').equals(hash).primaryKeys()
    if (!files.length) return []
    const ids = new Set(files as string[])
    return db.catalogItems.filter((i) => !!i.imageFileId && ids.has(i.imageFileId)).toArray()
  },
}

/* ---------------- Services ---------------- */

export type NewServiceData = Pick<Service, 'name' | 'categoryId' | 'assetType' | 'prefix'> &
  Partial<
    Pick<
      Service,
      | 'description'
      | 'price'
      | 'catalogItemIds'
      | 'coverFileId'
      | 'status'
      | 'slots'
      | 'slotMode'
      | 'timer'
      | 'kind'
      | 'whenFull'
      | 'deliveryTime'
      | 'revisionsIncluded'
      | 'quantityDiscounts'
      | 'addonGroups'
      | 'customizables'
      | 'packages'
      | 'licenses'
    >
  >

/** First free variant of a prefix (YSU → YSUB, YSUC…) for duplicates. */
async function freePrefix(base: string): Promise<string> {
  if (!(await validatePrefix(base))) return base
  const stem = base.slice(0, 5)
  for (const ch of 'BCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const p = stem + ch
    if (PREFIX_RE.test(p) && !(await validatePrefix(p))) return p
  }
  throw new Error(t('data.repos.noFreePrefix'))
}

export const keepsTimer = (s: Pick<Service, 'status' | 'timer'>, next: Service['status'], now = new Date()): boolean => {
  if (s.status !== 'draft' || next === 'archived' || !s.timer) return false
  const at = localTimeIn(s.timer.tz, now)
  return [s.timer.start, s.timer.end].every((x) => !x || x > at)
}

export const servicesRepo = {
  async create(data: NewServiceData) {
    const err = await validatePrefix(data.prefix)
    if (err) throw new Error(err)
    const last = await db.services.where('categoryId').equals(data.categoryId).sortBy('sortOrder')
    const rec: Service = newRecord({
      description: '',
      catalogItemIds: [],
      status: 'open' as const,
      ...data,
      sortOrder: (last.at(-1)?.sortOrder ?? -1) + 1,
      code: await nextCode('service'),
    })
    await db.services.add(rec)
    return rec
  },
  /** Update; a changed prefix is validated. Existing asset codes never change. */
  async update(id: UUID, patch: Patch<Omit<Service, 'code'>>) {
    if (patch.prefix !== undefined) {
      const cur = await db.services.get(id)
      if (cur && cur.prefix !== patch.prefix) {
        const err = await validatePrefix(patch.prefix, { serviceId: id })
        if (err) throw new Error(err)
      }
    }
    return db.services.update(id, touch(patch))
  },
  /**
   * A status picked by hand replaces the timer, which would otherwise override it. A draft
   * being published keeps a timer that is still entirely ahead: that is what it was waiting for.
   */
  async setStatus(id: UUID, status: Service['status']) {
    await db.transaction('rw', db.services, async () => {
      const s = await db.services.get(id)
      if (s) await db.services.update(id, touch({ status, timer: keepsTimer(s, status) ? s.timer : undefined }))
    })
  },
  /** Kept for v1 callers: archive ↔ open. */
  setArchived: (id: UUID, archived: boolean) =>
    db.services.update(id, touch({ status: archived ? ('archived' as const) : ('open' as const), timer: undefined })),
  get: (id: UUID) => db.services.get(id),
  /** Persist the artist's order inside one category. */
  async reorder(orderedIds: UUID[]) {
    await db.transaction('rw', db.services, async () => {
      for (const [i, id] of orderedIds.entries()) await db.services.update(id, { sortOrder: i })
    })
  },
  async moveToCategory(id: UUID, categoryId: UUID) {
    const last = await db.services.where('categoryId').equals(categoryId).sortBy('sortOrder')
    await db.services.update(id, touch({ categoryId, sortOrder: (last.at(-1)?.sortOrder ?? -1) + 1 }))
  },
  /** Copy as a Draft with the same assets and a free prefix variant. */
  async duplicate(id: UUID) {
    const s = await db.services.get(id)
    if (!s) throw new Error(t('data.repos.serviceNotFound'))
    return servicesRepo.create({
      name: `${s.name} (copia)`,
      categoryId: s.categoryId,
      assetType: s.assetType,
      prefix: await freePrefix(s.prefix),
      description: s.description,
      price: s.price,
      catalogItemIds: [...s.catalogItemIds],
      coverFileId: s.coverFileId,
      kind: s.kind,
      slots: s.slots,
      slotMode: s.slotMode, // the timer is not copied: its dates belong to the original
      whenFull: s.whenFull,
      deliveryTime: s.deliveryTime,
      revisionsIncluded: s.revisionsIncluded,
      quantityDiscounts: s.quantityDiscounts,
      addonGroups: s.addonGroups,
      customizables: s.customizables,
      packages: s.packages, // files are shared, and kept while either service uses them
      licenses: s.licenses,
      status: 'draft',
    })
  },
  /** Commissions still being worked on (drafts included) that use this service. */
  openOrders: (id: UUID) =>
    db.orders.filter((o) => !FINISHED_STATUSES.includes(o.status) && o.items.some((i) => i.serviceId === id)).toArray(),
  /**
   * Permanently delete. Refused while an unfinished commission uses the service (archive it
   * instead). Assets stay in the catalog; finished orders keep their snapshot.
   */
  async remove(id: UUID) {
    const s = await db.transaction('rw', [db.services, db.orders], async () => {
      const cur = await db.services.get(id)
      if (!cur) return undefined
      if ((await servicesRepo.openOrders(id)).length) throw new Error(t('data.repos.serviceHasOpenOrders'))
      await db.services.delete(id)
      return cur
    })
    if (!s) return
    for (const f of [s.coverFileId, ...packageFileIds(s.packages)]) await deleteIfUnreferenced(f)
  },
}

/* ---------------- Orders ---------------- */

export function emptyOrderData(clientId: UUID, pricingRules: PricingRules = DEFAULT_PRICING_RULES): NewData<Order> {
  return {
    clientId,
    status: 'draft',
    items: [],
    rush: 'standard',
    commercial: false,
    serviceSelections: [],
    privacy: { option: 'public', notes: '' },
    pricingRules,
    platforms: ['twitch'],
    palette: [],
    referenceFileIds: [],
    notes: '',
    templateIds: [],
    generatedFileIds: [],
    statusHistory: [{ status: 'draft', at: nowISO() }],
    payments: [],
  }
}

/** Read and write in one transaction, so two quick taps never lose one another. */
const editOrder = (id: UUID, fn: (o: Order) => Partial<Order> | undefined) =>
  db.transaction('rw', db.orders, async () => {
    const o = await db.orders.get(id)
    const patch = o && fn(o)
    if (patch) await db.orders.update(id, touch(patch))
  })

export const ordersRepo = {
  async create(data: NewData<Order>): Promise<Order> {
    const rec: Order = newRecord({ ...data, code: await nextCode('order') })
    await db.orders.add(rec)
    return rec
  },
  update: (id: UUID, patch: Patch<Order>) => db.orders.update(id, touch(patch)),
  get: (id: UUID) => db.orders.get(id),
  async setStatus(id: UUID, status: OrderStatus) {
    await editOrder(id, (o) => {
      if (o.status === status) return
      const payments = paymentsOnStatus(o)
      return { status, statusHistory: [...o.statusHistory, { status, at: nowISO() }], ...(payments ? { payments } : {}) }
    })
  },
  /** Payments, phase and revisions are written here only, never by the wizard's autosave. */
  addPayment: (id: UUID, p: Omit<Payment, 'id'>) =>
    editOrder(id, (o) => ({ payments: [...(o.payments ?? []), { ...p, id: uuid() }].sort((a, b) => a.date.localeCompare(b.date)) })),
  removePayment: (id: UUID, paymentId: UUID) =>
    editOrder(id, (o) => ({ payments: (o.payments ?? []).filter((p) => p.id !== paymentId) })),
  /** Start tracking the payments of a commission finished before 3.1. */
  trackPayments: (id: UUID) => editOrder(id, (o) => ({ payments: o.payments ?? [] })),
  setPhase: (id: UUID, phase: OrderPhase | undefined) => editOrder(id, () => ({ phase })),
  addRevision: (id: UUID, note = '') =>
    editOrder(id, (o) => ({ revisions: [...(o.revisions ?? []), { id: uuid(), at: nowISO(), phase: o.phase, note: note.trim() }] })),
  removeRevision: (id: UUID, revisionId: UUID) =>
    editOrder(id, (o) => ({ revisions: (o.revisions ?? []).filter((r) => r.id !== revisionId) })),
  setRevisionsIncluded: (id: UUID, n: number | undefined) => editOrder(id, () => ({ revisionsIncluded: n })),
  async addGeneratedFiles(id: UUID, fileIds: UUID[]) {
    const o = await db.orders.get(id)
    if (!o) return
    await db.orders.update(id, touch({ generatedFileIds: [...new Set([...o.generatedFileIds, ...fileIds])] }))
  },
  async addTemplate(id: UUID, templateId: UUID) {
    const o = await db.orders.get(id)
    if (!o) return
    await db.orders.update(id, touch({ templateIds: [...new Set([...o.templateIds, templateId])] }))
  },
  /** Hard-delete a draft (and its reference images). Non-draft orders should be archived instead. */
  async deleteDraft(id: UUID) {
    const o = await db.orders.get(id)
    if (!o || o.status !== 'draft') throw new Error(t('data.repos.onlyDraftsDeletable'))
    await db.orders.delete(id)
    await deleteFiles(o.referenceFileIds)
    // Package files belong to the service: removed only if it dropped them in the meantime.
    for (const f of orderPackageFileIds(o)) await deleteIfUnreferenced(f)
  },
}

/* ---------------- Templates ---------------- */

export const templatesRepo = {
  async create(data: NewData<Template>): Promise<Template> {
    const rec: Template = newRecord({ ...data, code: await nextCode('template') })
    await db.templates.add(rec)
    if (rec.orderId) await ordersRepo.addTemplate(rec.orderId, rec.id)
    return rec
  },
  update: (id: UUID, patch: Patch<Template>) => db.templates.update(id, touch(patch)),
  get: (id: UUID) => db.templates.get(id),
  /** Remove a template (e.g. roll back a failed export) and unlink it from its order. */
  async remove(id: UUID) {
    const t = await db.templates.get(id)
    if (!t) return
    if (t.orderId) {
      const o = await db.orders.get(t.orderId)
      if (o) await db.orders.update(o.id, touch({ templateIds: o.templateIds.filter((x) => x !== id) }))
    }
    if (t.pngFileId) await deleteFiles([t.pngFileId])
    await db.templates.delete(id)
  },
}

/* ---------------- Presets ---------------- */

export const presetsRepo = {
  async create(data: Omit<Preset, keyof BaseRecord>) {
    const rec: Preset = newRecord(data)
    await db.presets.add(rec)
    return rec
  },
  update: (id: UUID, patch: Partial<Omit<Preset, keyof BaseRecord>>) => db.presets.update(id, touch(patch)),
  remove: (id: UUID) => db.presets.delete(id),
  byKind: (kind: Preset['kind']) => db.presets.where('kind').equals(kind).toArray(),
}

/* ---------------- Slice sets ---------------- */

export const sliceSetsRepo = {
  async create(data: Omit<SliceSet, keyof BaseRecord>) {
    const rec: SliceSet = newRecord(data)
    await db.sliceSets.add(rec)
    if (rec.orderId) await ordersRepo.addGeneratedFiles(rec.orderId, rec.items.map((i) => i.fileId))
    return rec
  },
  get: (id: UUID) => db.sliceSets.get(id),
  /** Twitch asset: panel width or original size. */
  setPanel: (id: UUID, fileId: UUID, panel: boolean) =>
    db.transaction('rw', db.sliceSets, async () => {
      const s = await db.sliceSets.get(id)
      if (s) await db.sliceSets.update(id, touch({ items: s.items.map((i) => (i.fileId === fileId ? { ...i, panel } : i)) }))
    }),
}

/* ---------------- Palette library ---------------- */

export const palettesRepo = {
  async create(data: Omit<SavedPalette, keyof BaseRecord>) {
    const rec: SavedPalette = newRecord(data)
    await db.palettes.add(rec)
    return rec
  },
  update: (id: UUID, patch: Partial<Omit<SavedPalette, keyof BaseRecord>>) => db.palettes.update(id, touch(patch)),
  remove: (id: UUID) => db.palettes.delete(id),
}

export function newPaletteColor(hex = '#B9A8EA', name = '', notes = ''): PaletteColor {
  return { id: uuid(), hex: hex.toUpperCase(), name, notes }
}

export function isValidHex(hex: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(hex)
}

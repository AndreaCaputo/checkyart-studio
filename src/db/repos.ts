/**
 * Typed data access for every entity. UIs should use these instead of raw `db.*`
 * writes, so codes, timestamps and relations stay consistent.
 * Reads for live UIs: use `useLiveQuery(() => db.table...)` directly.
 */
import { db } from './db'
import { nextCode } from './codes'
import { newRecord, nowISO, touch, uuid } from './records'
import { deleteFiles } from './files'
import type {
  BaseRecord,
  CatalogItem,
  Category,
  Client,
  Order,
  OrderStatus,
  PaletteColor,
  Preset,
  SavedPalette,
  Service,
  SliceSet,
  Template,
  UUID,
} from './types'

type NewData<T extends BaseRecord> = Omit<T, keyof BaseRecord | 'code'>
type Patch<T extends BaseRecord> = Partial<Omit<T, keyof BaseRecord>>

/* ---------------- Clients ---------------- */

export const clientsRepo = {
  async create(data: Omit<NewData<Client>, 'archived'> & { archived?: boolean }): Promise<Client> {
    const rec: Client = newRecord({ ...data, archived: data.archived ?? false, code: await nextCode('client') })
    await db.clients.add(rec)
    return rec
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

/* ---------------- Catalog ---------------- */

export const catalogRepo = {
  async create(data: Omit<NewData<CatalogItem>, 'status' | 'tags'> & Partial<Pick<CatalogItem, 'status' | 'tags'>>) {
    const rec: CatalogItem = newRecord({
      ...data,
      status: data.status ?? 'active',
      tags: data.tags ?? [],
      code: await nextCode(`catalog:${data.category}`),
    })
    await db.catalogItems.add(rec)
    return rec
  },
  update: (id: UUID, patch: Patch<CatalogItem>) => db.catalogItems.update(id, touch(patch)),
  setArchived: (id: UUID, archived: boolean) =>
    db.catalogItems.update(id, touch({ status: archived ? 'archived' : 'active' } as const)),
  get: (id: UUID) => db.catalogItems.get(id),
  byCategory: (category: Category) => db.catalogItems.where('category').equals(category).toArray(),
}

/* ---------------- Services ---------------- */

export const servicesRepo = {
  async create(data: Omit<NewData<Service>, 'status'> & { status?: Service['status'] }) {
    const rec: Service = newRecord({ ...data, status: data.status ?? 'active', code: await nextCode('service') })
    await db.services.add(rec)
    return rec
  },
  update: (id: UUID, patch: Patch<Service>) => db.services.update(id, touch(patch)),
  setArchived: (id: UUID, archived: boolean) =>
    db.services.update(id, touch({ status: archived ? 'archived' : 'active' } as const)),
  get: (id: UUID) => db.services.get(id),
}

/* ---------------- Orders ---------------- */

export function emptyOrderData(clientId: UUID): NewData<Order> {
  return {
    clientId,
    status: 'draft',
    category: 'ych',
    items: [],
    platforms: ['twitch'],
    palette: [],
    referenceFileIds: [],
    notes: '',
    templateIds: [],
    generatedFileIds: [],
    statusHistory: [{ status: 'draft', at: nowISO() }],
  }
}

export const ordersRepo = {
  async create(data: NewData<Order>): Promise<Order> {
    const rec: Order = newRecord({ ...data, code: await nextCode('order') })
    await db.orders.add(rec)
    return rec
  },
  update: (id: UUID, patch: Patch<Order>) => db.orders.update(id, touch(patch)),
  get: (id: UUID) => db.orders.get(id),
  async setStatus(id: UUID, status: OrderStatus) {
    const o = await db.orders.get(id)
    if (!o || o.status === status) return
    await db.orders.update(id, touch({ status, statusHistory: [...o.statusHistory, { status, at: nowISO() }] }))
  },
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
    if (!o || o.status !== 'draft') throw new Error('Solo le bozze possono essere eliminate.')
    await deleteFiles(o.referenceFileIds)
    await db.orders.delete(id)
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

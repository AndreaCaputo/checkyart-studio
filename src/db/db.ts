import Dexie, { type EntityTable } from 'dexie'
import type {
  CatalogItem,
  Client,
  Counter,
  Order,
  Preset,
  SavedPalette,
  Service,
  SliceSet,
  Setting,
  StoredFile,
  Template,
} from './types'

export class CheckyartDB extends Dexie {
  clients!: EntityTable<Client, 'id'>
  catalogItems!: EntityTable<CatalogItem, 'id'>
  services!: EntityTable<Service, 'id'>
  orders!: EntityTable<Order, 'id'>
  templates!: EntityTable<Template, 'id'>
  presets!: EntityTable<Preset, 'id'>
  files!: EntityTable<StoredFile, 'id'>
  settings!: EntityTable<Setting, 'key'>
  counters!: EntityTable<Counter, 'key'>
  sliceSets!: EntityTable<SliceSet, 'id'>
  palettes!: EntityTable<SavedPalette, 'id'>

  constructor(name = 'checkyart-studio') {
    super(name)
    this.version(1).stores({
      clients: 'id, &code, username, displayName, archived, createdAt',
      catalogItems: 'id, &code, category, status, name, createdAt, *tags',
      services: 'id, &code, category, status, createdAt',
      orders: 'id, &code, clientId, status, category, serviceId, createdAt, updatedAt',
      templates: 'id, &code, orderId, createdAt',
      presets: 'id, kind, name',
      files: 'id, kind, createdAt',
      settings: 'key',
      counters: 'key',
    })
    // v2: Auto-Slicer output sets and the palette library.
    this.version(2).stores({
      sliceSets: 'id, orderId, templateId, createdAt',
      palettes: 'id, name, clientId, createdAt',
    })
  }
}

export const db = new CheckyartDB()

/** All table names, in a stable order (used by backup/restore). */
export const TABLE_NAMES = [
  'clients',
  'catalogItems',
  'services',
  'orders',
  'templates',
  'presets',
  'sliceSets',
  'palettes',
  'settings',
  'counters',
] as const

export type TableName = (typeof TABLE_NAMES)[number]

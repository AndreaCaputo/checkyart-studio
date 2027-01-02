import { t } from '@/i18n'
import { LAST_BACKUP_KEY } from './settings'
import { db, TABLE_NAMES, type CheckyartDB, type TableName } from './db'
import { SCHEMA_VERSION, type StoredFile } from './types'
import { migrateTablesToV3, type Tables } from './migrate'

export const BACKUP_FORMAT = 'checkyart-backup'
/**
 * v2 = app 2.0 data model (schema v3). v1 backups are migrated on import.
 * v3 = app 3.0 (schema v4): only optional fields were added, so v2 files import as they are;
 * the bump makes 2.x apps refuse a file they would not fully understand.
 * v4 = app 3.1 (schema v5): payments, phases and revisions, all optional too.
 * v5 = app 3.3 (schema v7): portfolio table. Older files simply have no works.
 */
export const BACKUP_FORMAT_VERSION = 5
export const APP_VERSION = '3.12.0'

export interface BackupFileEntry extends Omit<StoredFile, 'blob'> {
  data: string // base64
}

export interface BackupDocument {
  format: typeof BACKUP_FORMAT
  formatVersion: number
  schemaVersion: number
  appVersion: string
  exportedAt: string
  tables: Record<TableName, unknown[]>
  files: BackupFileEntry[]
}

export interface BackupSummary {
  exportedAt: string
  appVersion: string
  counts: Record<TableName | 'files', number>
}

/* ---------- base64 helpers (chunked, no giant strings) ---------- */

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

export function base64ToBlob(b64: string, mime: string): Blob {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

/* ---------- export ---------- */

/**
 * Build the full backup as a Blob made of parts: table data first, then each file
 * serialized on its own, so we never hold one enormous JSON string in memory.
 */
export async function exportBackup(database: CheckyartDB = db): Promise<Blob> {
  const tables = {} as Record<TableName, unknown[]>
  for (const name of TABLE_NAMES) tables[name] = await database.table(name).toArray()

  const header = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
  }
  const headJson = JSON.stringify(header)
  const parts: BlobPart[] = [headJson.slice(0, -1), ',"files":[']

  const ids = (await database.files.toCollection().primaryKeys()) as string[]
  let first = true
  for (const id of ids) {
    const f = await database.files.get(id)
    if (!f) continue
    const { blob, ...meta } = f
    const entry: BackupFileEntry = { ...meta, data: await blobToBase64(blob) }
    parts.push((first ? '' : ',') + JSON.stringify(entry))
    first = false
  }
  parts.push(']}')
  return new Blob(parts, { type: 'application/json' })
}

export function backupFileName(date = new Date()): string {
  const d = date.toISOString().slice(0, 16).replace('T', '_').replace(':', '-')
  return `checkyart-backup_${d}.json`
}

/* ---------- validation ---------- */

export class BackupError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Validate a parsed backup. Throws BackupError with a readable message. */
export function validateBackup(raw: unknown): BackupDocument {
  if (!isObj(raw)) throw new BackupError(t('data.backup.notObject'))
  if (raw.format !== BACKUP_FORMAT) throw new BackupError(t('data.backup.notBackup'))
  if (typeof raw.formatVersion !== 'number') throw new BackupError(t('data.backup.noVersion'))
  if (raw.formatVersion > BACKUP_FORMAT_VERSION)
    throw new BackupError(
      t('data.backup.tooNew', { v: raw.formatVersion }),
    )
  if (!isObj(raw.tables)) throw new BackupError(t('data.backup.noTables'))
  for (const name of TABLE_NAMES) {
    const tbl = raw.tables[name]
    if (tbl !== undefined && !Array.isArray(tbl)) throw new BackupError(t('data.backup.badTable', { name }))
    for (const row of (tbl as unknown[]) ?? []) {
      if (!isObj(row)) throw new BackupError(t('data.backup.badRecord', { name }))
      const key = name === 'settings' || name === 'counters' ? 'key' : 'id'
      if (typeof row[key] !== 'string') throw new BackupError(t('data.backup.noKey', { key, name }))
    }
  }
  if (!Array.isArray(raw.files)) throw new BackupError(t('data.backup.noFiles'))
  for (const f of raw.files) {
    if (!isObj(f) || typeof f.id !== 'string' || typeof f.data !== 'string' || typeof f.mime !== 'string')
      throw new BackupError(t('data.backup.badFile'))
  }
  // Fill in tables missing from older backups.
  let tables = { ...(raw.tables as Record<string, unknown[]>) }
  for (const name of TABLE_NAMES) tables[name] ??= []
  // Older formats: bring rows to the current data model before anything reads them.
  if (raw.formatVersion < 2) tables = migrateTablesToV3(tables as Tables)
  return { ...(raw as unknown as BackupDocument), tables: tables as Record<TableName, unknown[]> }
}

export async function parseBackupFile(file: Blob): Promise<BackupDocument> {
  let raw: unknown
  try {
    raw = JSON.parse(await file.text())
  } catch {
    throw new BackupError(t('data.backup.unreadable'))
  }
  return validateBackup(raw)
}

export function summarizeBackup(doc: BackupDocument): BackupSummary {
  const counts = {} as BackupSummary['counts']
  for (const name of TABLE_NAMES) counts[name] = doc.tables[name].length
  counts.files = doc.files.length
  return { exportedAt: doc.exportedAt, appVersion: doc.appVersion, counts }
}

/* ---------- restore ---------- */

/**
 * Replace ALL local data with the backup content, in one transaction:
 * either everything is restored or nothing changes.
 */
export async function restoreBackup(doc: BackupDocument, database: CheckyartDB = db): Promise<void> {
  // Decode files before opening the transaction (no async non-Dexie work inside it).
  const files: StoredFile[] = doc.files.map(({ data, ...meta }) => ({
    ...(meta as Omit<StoredFile, 'blob'>),
    blob: base64ToBlob(data, meta.mime),
  }))
  const tables = [...TABLE_NAMES.map((n) => database.table(n)), database.files]
  await database.transaction('rw', tables, async () => {
    for (const t of tables) await t.clear()
    for (const name of TABLE_NAMES) {
      const rows = doc.tables[name]
      if (rows.length) await database.table(name).bulkAdd(rows)
    }
    if (files.length) await database.files.bulkAdd(files)
    // The restored rows are exactly this file: that is this device's last backup.
    await database.table('settings').put({ key: LAST_BACKUP_KEY, value: { at: doc.exportedAt } })
  })
}

/* ---------- storage persistence ---------- */

export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

export async function storageEstimate(): Promise<{ usage: number; quota: number; persisted: boolean } | null> {
  if (!navigator.storage?.estimate) return null
  const { usage = 0, quota = 0 } = await navigator.storage.estimate()
  const persisted = (await navigator.storage.persisted?.()) ?? false
  return { usage, quota, persisted }
}

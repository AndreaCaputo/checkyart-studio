import { t } from '@/i18n'
import { db, type CheckyartDB } from './db'
import { DEFAULT_CODE_PREFIXES, type CodePrefixes, type Service, type UUID } from './types'

export type CodeKind = 'client' | 'order' | 'template' | 'service'

const PAD: Record<CodeKind, number> = { client: 3, order: 4, template: 4, service: 3 }
const ASSET_PAD = 3

export async function getCodePrefixes(database: CheckyartDB = db): Promise<CodePrefixes> {
  const row = await database.settings.get('codePrefixes')
  const stored = (row?.value ?? {}) as Partial<CodePrefixes>
  return {
    ...DEFAULT_CODE_PREFIXES,
    ...stored,
    catalog: { ...DEFAULT_CODE_PREFIXES.catalog, ...(stored.catalog ?? {}) },
  }
}

export async function setCodePrefixes(prefixes: CodePrefixes, database: CheckyartDB = db) {
  await database.settings.put({ key: 'codePrefixes', value: prefixes })
}

const prefixFor = (kind: CodeKind, p: CodePrefixes): string => p[kind]

export function formatCode(prefix: string, n: number, pad: number): string {
  return `${prefix}${String(n).padStart(pad, '0')}`
}

/**
 * Reserve the next progressive code atomically.
 * Counters are keyed by kind+prefix, so changing a prefix starts a fresh sequence
 * without colliding with existing codes.
 */
export async function nextCode(kind: CodeKind, database: CheckyartDB = db): Promise<string> {
  const prefixes = await getCodePrefixes(database)
  const prefix = prefixFor(kind, prefixes)
  const pad = PAD[kind]
  const key = `${kind}|${prefix}`
  return database.transaction('rw', database.counters, async () => {
    const current = (await database.counters.get(key))?.value ?? 0
    const next = current + 1
    await database.counters.put({ key, value: next })
    return formatCode(prefix, next, pad)
  })
}

/** Peek the next code without reserving it (for previews in forms). */
export async function peekCode(kind: CodeKind, database: CheckyartDB = db): Promise<string> {
  const prefixes = await getCodePrefixes(database)
  const prefix = prefixFor(kind, prefixes)
  const current = (await database.counters.get(`${kind}|${prefix}`))?.value ?? 0
  return formatCode(prefix, current + 1, PAD[kind])
}

/* ---------------- Asset codes: SERVICE PREFIX + sequential number ---------------- */

/**
 * Reserve the next asset code for a prefix (e.g. YSU → YSU004). Counters only go up,
 * so deleting an asset never frees its code; existing codes are skipped as well.
 */
export async function nextAssetCode(prefix: string, database: CheckyartDB = db): Promise<string> {
  const key = `asset|${prefix}`
  return database.transaction('rw', database.counters, database.catalogItems, async () => {
    let n = (await database.counters.get(key))?.value ?? 0
    let code: string
    do {
      n += 1
      code = formatCode(prefix, n, ASSET_PAD)
    } while (await database.catalogItems.where('code').equals(code).count())
    await database.counters.put({ key, value: n })
    return code
  })
}

/** Code the next asset with this prefix would get (nothing is reserved). */
export async function peekAssetCode(prefix: string, database: CheckyartDB = db): Promise<string> {
  const n = (await database.counters.get(`asset|${prefix}`))?.value ?? 0
  return formatCode(prefix, n + 1, ASSET_PAD)
}

export const PREFIX_RE = /^[A-Z]{2,6}$/
/** Default prefixes of assets without a service: one letter is fine too (A001). Service prefixes have two or more, so they never meet. */
export const ASSET_PREFIX_RE = /^[A-Z]{1,6}$/

/**
 * Check a service prefix. Letters only (2–6), so "YS"+"U001" can never equal "YSU"+"001";
 * not the same as another active service's prefix nor a record-code prefix.
 * Returns an error message, or null when the prefix is fine.
 */
export async function validatePrefix(
  prefix: string,
  opts: { serviceId?: UUID } = {},
  database: CheckyartDB = db,
): Promise<string | null> {
  if (!PREFIX_RE.test(prefix)) return t('data.codes.prefixFormat')
  const record = await getCodePrefixes(database)
  const reserved = [record.client, record.order, record.template, record.service].map((p) => p.replace(/[^A-Z]/gi, '').toUpperCase())
  if (reserved.includes(prefix)) return t('data.codes.prefixReserved', { prefix })
  const clash = (await database.services.toArray()).find(
    (s: Service) => s.id !== opts.serviceId && s.status !== 'archived' && s.prefix === prefix,
  )
  if (clash) return t('data.codes.prefixClash', { prefix, name: clash.name })
  return null
}

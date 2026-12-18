import { db, type CheckyartDB } from './db'
import { DEFAULT_CODE_PREFIXES, type Category, type CodePrefixes } from './types'

export type CodeKind = 'client' | 'order' | 'template' | 'service' | `catalog:${Category}`

const PAD: Record<string, number> = { client: 3, order: 4, template: 4, service: 3, catalog: 3 }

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

function prefixFor(kind: CodeKind, p: CodePrefixes): string {
  if (kind.startsWith('catalog:')) return p.catalog[kind.slice(8) as Category]
  return p[kind as Exclude<CodeKind, `catalog:${Category}`>]
}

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
  const pad = PAD[kind.split(':')[0]]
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
  return formatCode(prefix, current + 1, PAD[kind.split(':')[0]])
}

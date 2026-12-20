import { db, type CheckyartDB } from './db'
import { formatCode } from './codes'
import type { UUID } from './types'

/**
 * Prefix change → re-code the service's assets (since 2.4.0).
 *
 * Only assets in `itemIds` whose code is exactly OLD + digits move, keeping their number
 * (YSU001 → YCH001). An asset linked here that carries another service's prefix keeps it.
 * Copies of codes already written into orders, templates and slice sets are history and
 * are not touched.
 */
export interface RecodeMove {
  id: UUID
  from: string
  to: string
}

export interface RecodePlan {
  moves: RecodeMove[]
  /** Target codes already held by an asset outside this rename. */
  collisions: string[]
  /** Counter value the new prefix must reach (codes never go backwards). */
  counter: number
  /** Code the next new asset of the service will get after the change. */
  nextCode: string
}

const ASSET_PAD = 3
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export async function planPrefixRecode(
  itemIds: UUID[],
  oldPrefix: string,
  newPrefix: string,
  database: CheckyartDB = db,
): Promise<RecodePlan> {
  const re = new RegExp(`^${escape(oldPrefix)}(\\d+)$`)
  const items = (await database.catalogItems.bulkGet([...new Set(itemIds)])).filter((i) => !!i)
  const moves: RecodeMove[] = []
  let maxMoved = 0
  for (const it of items) {
    const m = re.exec(it.code)
    if (!m) continue
    const n = Number(m[1])
    maxMoved = Math.max(maxMoved, n)
    moves.push({ id: it.id, from: it.code, to: `${newPrefix}${m[1]}` })
  }
  moves.sort((a, b) => a.from.localeCompare(b.from))
  const movingIds = new Set(moves.map((m) => m.id))
  const holders = await database.catalogItems.where('code').anyOf(moves.map((m) => m.to)).toArray()
  const collisions = holders.filter((h) => !movingIds.has(h.id)).map((h) => h.code)
  const cNew = (await database.counters.get(`asset|${newPrefix}`))?.value ?? 0
  const cOld = (await database.counters.get(`asset|${oldPrefix}`))?.value ?? 0
  const counter = Math.max(cNew, moves.length ? cOld : 0, maxMoved)
  return { moves, collisions, counter, nextCode: formatCode(newPrefix, counter + 1, ASSET_PAD) }
}

/**
 * Apply a plan atomically together with the service's new prefix.
 * Re-plans inside the transaction, so a stale preview can never write a duplicate.
 */
export async function applyPrefixRecode(
  serviceId: UUID,
  itemIds: UUID[],
  oldPrefix: string,
  newPrefix: string,
  database: CheckyartDB = db,
): Promise<RecodePlan> {
  return database.transaction('rw', database.services, database.catalogItems, database.counters, async () => {
    const plan = await planPrefixRecode(itemIds, oldPrefix, newPrefix, database)
    if (plan.collisions.length) throw new RecodeCollisionError(plan.collisions)
    const now = new Date().toISOString()
    for (const m of plan.moves) await database.catalogItems.update(m.id, { code: m.to, updatedAt: now })
    await database.counters.put({ key: `asset|${newPrefix}`, value: plan.counter })
    await database.services.update(serviceId, { prefix: newPrefix, updatedAt: now })
    return plan
  })
}

export class RecodeCollisionError extends Error {
  constructor(public codes: string[]) {
    super(`codes in use: ${codes.join(', ')}`)
  }
}

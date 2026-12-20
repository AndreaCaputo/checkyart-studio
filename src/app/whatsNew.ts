import { db, type CheckyartDB } from '@/db/db'
import { APP_VERSION } from '@/db/backup'

const KEY = 'lastSeenVersion'

/**
 * The version to announce after an update, or null.
 * - Same version already seen → nothing.
 * - Never recorded: a fresh install stays quiet (and records the version);
 *   a device with data came from 2.0 or earlier, which had no record → announce.
 */
export async function pendingUpdateNotice(database: CheckyartDB = db): Promise<string | null> {
  const row = await database.settings.get(KEY)
  const seen = row?.value as string | undefined
  if (seen === APP_VERSION) return null
  if (!seen) {
    const hasData = (await database.orders.count()) > 0 || (await database.clients.count()) > 0
    if (!hasData) {
      await markVersionSeen(database)
      return null
    }
  }
  return APP_VERSION
}

export async function markVersionSeen(database: CheckyartDB = db) {
  await database.settings.put({ key: KEY, value: APP_VERSION })
}

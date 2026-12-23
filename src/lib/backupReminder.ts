/** When to remind about the backup. Pure: the caller reads the data. */
export const BACKUP_REMINDER_DAYS = 7
/** "Later" hides the notice for this long. */
export const BACKUP_SNOOZE_DAYS = 1
const DAY = 86_400_000

export interface BackupState {
  /** ISO time of the last backup made on (or restored to) this device. */
  last?: string
  /** ISO time of the newest change to the artist's data; undefined = no data. */
  changed?: string
  snoozedUntil?: string
}

export type BackupNotice = { kind: 'never' } | { kind: 'old'; days: number } | null

export function backupNotice({ last, changed, snoozedUntil }: BackupState, now: Date): BackupNotice {
  if (!changed) return null
  if (snoozedUntil && now.toISOString() < snoozedUntil) return null
  if (!last) return { kind: 'never' }
  if (changed <= last) return null
  const days = Math.floor((now.getTime() - Date.parse(last)) / DAY)
  return days >= BACKUP_REMINDER_DAYS ? { kind: 'old', days } : null
}

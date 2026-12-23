import { useLiveQuery } from 'dexie-react-hooks'
import { Download, HardDrive } from 'lucide-react'
import { useBackup } from '@/app/useBackup'
import { getBackupState, snoozeBackup } from '@/db/settings'
import { useT } from '@/i18n'
import { BACKUP_SNOOZE_DAYS, backupNotice } from '@/lib/backupReminder'
import { Button } from '@/ui/Button'

/** Shown only when there are changes that no recent backup contains. */
export function BackupNotice({ now }: { now: Date }) {
  const { t } = useT()
  const { run, exporting } = useBackup()
  const state = useLiveQuery(() => getBackupState(), [])
  const notice = state && backupNotice(state, now)
  if (!notice) return null
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl bg-butter/60 border border-butter px-4 py-3">
      <HardDrive className="size-5 shrink-0 text-butter-ink" aria-hidden />
      <p className="flex-1 min-w-56 text-sm">
        <strong>{notice.kind === 'never' ? t('dashboard.backup.never') : t('dashboard.backup.old', { n: notice.days })}</strong>{' '}
        {t('dashboard.backup.why')}
      </p>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={() => void snoozeBackup(new Date(Date.now() + BACKUP_SNOOZE_DAYS * 86_400_000).toISOString())}>
          {t('dashboard.backup.later')}
        </Button>
        <Button icon={<Download className="size-4" />} disabled={exporting} onClick={run}>
          {exporting ? t('settings.backup.preparing') : t('dashboard.backup.now')}
        </Button>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { backupFileName, exportBackup } from '@/db/backup'
import { setLastBackup } from '@/db/settings'
import { t } from '@/i18n'
import { downloadBlob, formatBytes } from '@/lib/download'
import { useToast } from '@/ui/Toast'

/** Download a full backup and remember when: used by Settings and by the Dashboard notice. */
export function useBackup() {
  const toast = useToast()
  const [exporting, setExporting] = useState(false)
  async function run() {
    setExporting(true)
    try {
      const at = new Date().toISOString() // before reading: later edits are not in the file
      const blob = await exportBackup()
      downloadBlob(blob, backupFileName())
      await setLastBackup(at)
      toast(t('settings.backup.exported', { size: formatBytes(blob.size) }))
    } catch (e) {
      toast(t('settings.backup.exportFailed', { message: (e as Error).message }), 'error')
    } finally {
      setExporting(false)
    }
  }
  return { run, exporting }
}

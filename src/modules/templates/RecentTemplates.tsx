import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Download, FolderOpen } from 'lucide-react'
import { db } from '@/db/db'
import { useT } from '@/i18n'
import type { Template } from '@/db/types'
import { downloadBlob, formatDate } from '@/lib/download'
import { Button } from '@/ui/Button'
import { Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'

export async function downloadTemplatePng(t: Template): Promise<boolean> {
  if (!t.pngFileId) return false
  const f = await db.files.get(t.pngFileId)
  if (!f) return false
  downloadBlob(f.blob, f.name)
  return true
}

/** Recently saved templates with open / download. */
export function RecentTemplates({ limit = 8 }: { limit?: number }) {
  const { t, tp } = useT()
  const toast = useToast()
  const list = useLiveQuery(() => db.templates.orderBy('createdAt').reverse().limit(limit).toArray(), [limit])
  if (!list) return null

  return (
    <section className="card p-5">
      <h2 className="mb-4 text-lg font-semibold">{t('templates.recent.title')}</h2>
      {list.length === 0 ? (
        <p className="text-sm text-ink-soft">{t('templates.recent.empty')}</p>
      ) : (
        <ul className="grid gap-2">
          {list.map((tpl) => (
            <li key={tpl.id} className="flex items-center gap-3 rounded-2xl border border-line p-2 pr-3">
              <Thumb fileId={tpl.pngFileId} className="h-14 w-20" />
              <Link to={`/toolbox/template?template=${tpl.id}`} className="min-w-0 flex-1 hover:text-deep-purple">
                <p className="truncate font-semibold">
                  <span className="text-deep-purple">{tpl.code}</span> · {tpl.clientName}
                </p>
                <p className="text-xs text-ink-soft tabular-nums">
                  {formatDate(tpl.createdAt)} · {tp('templates.recent.cells', tpl.cells.length)} · {tpl.settings.canvasWidth}×{tpl.settings.canvasHeight}
                </p>
              </Link>
              <Link
                to={`/toolbox/template?template=${tpl.id}`}
                aria-label={t('templates.recent.open', { code: tpl.code })}
                className="grid size-11 place-items-center rounded-full text-ink-soft hover:bg-lavender-light hover:text-deep-purple"
              >
                <FolderOpen className="size-5" />
              </Link>
              <Button
                variant="ghost"
                size="sm"
                aria-label={t('templates.recent.download', { code: tpl.code })}
                className="size-11 !px-0"
                onClick={async () => {
                  if (!(await downloadTemplatePng(tpl))) toast(t('templates.recent.pngMissing'), 'error')
                }}
              >
                <Download className="size-5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

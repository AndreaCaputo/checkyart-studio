/** Detail panel: the ready-made packages of a commission, downloadable as ZIP. */
import { useState } from 'react'
import { Archive, Download } from 'lucide-react'
import { useT } from '@/i18n'
import type { ChosenPackage, Order } from '@/db/types'
import { downloadBlob } from '@/lib/download'
import { buildPackageZip, packageZipName } from '@/lib/packageZip'
import { orderPackages, packageFileCount } from '@/lib/serviceOptions'
import { Button } from '@/ui/Button'
import { useToast } from '@/ui/Toast'

export function FilesToDeliver({ order }: { order: Order }) {
  const { t, tp } = useT()
  const toast = useToast()
  const [busy, setBusy] = useState<string>()
  const packages = orderPackages(order)
  if (!packages.length) return null

  async function download(key: string, list: ChosenPackage[], name: string) {
    setBusy(key)
    try {
      const { blob, missing } = await buildPackageZip(list)
      // Whatever is still stored is delivered; an empty archive is not.
      if (missing.length < packageFileCount(list)) downloadBlob(blob, packageZipName(name))
      if (missing.length) toast(t('commissions.detail.zipMissing', { names: missing.join(', ') }), 'error')
    } catch (e) {
      console.error(e)
      toast(t('commissions.detail.zipFailed', { message: (e as Error).message }), 'error')
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold">{t('commissions.detail.deliver')}</h2>
        {packages.length > 1 && (
          <Button icon={<Download className="size-4" />} disabled={busy !== undefined || !packageFileCount(packages)} onClick={() => download('all', packages, order.code)}>
            {t('commissions.detail.downloadAll')}
          </Button>
        )}
      </div>
      <ul className="grid gap-2">
        {packages.map((p, i) => (
          // Duplicated services share package ids, so the position is part of the key.
          <li key={`${i}:${p.packageId}`} className="flex flex-wrap items-center gap-3 rounded-2xl bg-canvas p-2 pl-3">
            <Archive className="size-4 text-deep-purple shrink-0" />
            <span className="flex-1 min-w-32">
              <span className="block text-sm font-semibold break-words">{p.name}</span>
              <span className="block text-xs text-ink-soft">{tp('commissions.choices.files', p.files.length)}</span>
            </span>
            <Button variant="secondary" disabled={busy !== undefined || !p.files.length} onClick={() => download(String(i), [p], p.name)}>
              {t('commissions.detail.downloadZip')}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}

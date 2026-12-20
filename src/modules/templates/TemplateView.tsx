import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Copy, Download, RefreshCw, Scissors } from 'lucide-react'
import { db } from '@/db/db'
import { saveFile } from '@/db/files'
import { templatesRepo } from '@/db/repos'
import { PLATFORM_LABEL, type Template } from '@/db/types'
import { formatDate } from '@/lib/download'
import { formatsLabel, getExportSpecs } from '@/modules/export/platformSpecs'
import { Button } from '@/ui/Button'
import { PageHeader } from '@/ui/PageHeader'
import { Tag } from '@/ui/misc'
import { useFileUrl } from '@/ui/useFileUrl'
import { useToast } from '@/ui/Toast'
import { chromeRects } from './layout'
import { assetCountLabel, assetKinds, fileSafe } from './labels'
import { renderTemplatePng } from './render'
import { downloadTemplatePng, RecentTemplates } from './RecentTemplates'
import { TipBox } from './Generator'

/** Re-render a saved template from its stored geometry (used only when the PNG is missing). */
async function regenerate(t: Template) {
  const specs = await getExportSpecs()
  const blob = await renderTemplatePng({
    canvasWidth: t.settings.canvasWidth,
    canvasHeight: t.settings.canvasHeight,
    settings: t.settings,
    cells: t.cells,
    ...chromeRects(t.settings),
    clientName: t.clientName,
    platforms: t.platforms,
    assetLabel: assetCountLabel(t.cells.length, t.settings.assetType),
    formatLines: assetKinds(t.settings.assetType).flatMap((k) => formatsLabel(specs, t.platforms, k)),
    code: t.code,
  })
  const pngFileId = await saveFile(blob, 'template', `${fileSafe(t.clientName)}_${t.code}_template.png`)
  await templatesRepo.update(t.id, { pngFileId })
}

export function TemplateView({ id }: { id: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const t = useLiveQuery(() => db.templates.get(id).then((x) => x ?? null), [id])
  const order = useLiveQuery(() => (t?.orderId ? db.orders.get(t.orderId) : undefined), [t?.orderId])
  const url = useFileUrl(t?.pngFileId)
  const [busy, setBusy] = useState(false)

  if (t === undefined) return null
  if (t === null)
    return (
      <div className="card p-8 text-center">
        <p className="font-semibold">Template non trovato.</p>
        <Button className="mt-4" variant="secondary" onClick={() => navigate('/toolbox/template')}>
          Nuovo template
        </Button>
      </div>
    )

  const s = t.settings
  return (
    <>
      <PageHeader
        eyebrow={`Template · ${formatDate(t.createdAt)}`}
        title={`${t.code} · ${t.clientName}`}
        description={`${assetCountLabel(t.cells.length, s.assetType)} · ${s.canvasWidth} × ${s.canvasHeight} px · celle ${s.cellSize} px`}
        actions={
          <>
            {order && (
              <Link to={`/commissions/${order.id}`} className="inline-flex h-11 items-center rounded-full bg-lavender-light px-4 text-sm font-semibold text-deep-purple hover:bg-lavender">
                ← {order.code}
              </Link>
            )}
            <Button variant="secondary" icon={<Copy className="size-4" />} onClick={() => navigate(`/toolbox/template?duplicate=${t.id}`)}>
              Duplicate as new
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="card grid gap-4 p-4 sm:p-6">
          {url ? (
            <img src={url} alt={`Template ${t.code}`} className="w-full rounded-xl shadow-[0_10px_40px_-18px_color-mix(in_srgb,var(--color-glow)_60%,transparent)]" />
          ) : (
            <div className="grid aspect-[4/3] place-items-center rounded-xl bg-lavender-light p-6 text-center text-sm text-ink-soft">
              {t.pngFileId ? 'Carico il PNG…' : 'Il PNG di questo template non è stato salvato. Rigeneralo dalla geometria salvata.'}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {t.pngFileId ? (
              <Button
                icon={<Download className="size-4" />}
                onClick={async () => {
                  if (!(await downloadTemplatePng(t))) toast('PNG non trovato nel database.', 'error')
                }}
              >
                Download PNG
              </Button>
            ) : (
              <Button
                icon={<RefreshCw className="size-4" />}
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await regenerate(t)
                    toast('PNG rigenerato.')
                  } catch (e) {
                    toast(`Rigenerazione non riuscita: ${(e as Error).message}`, 'error')
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                {busy ? 'Genero…' : 'Rigenera PNG'}
              </Button>
            )}
            <Button variant="secondary" icon={<Scissors className="size-4" />} onClick={() => navigate(`/toolbox/slicer?template=${t.id}`)}>
              Open Auto-Slicer
            </Button>
          </div>
          <TipBox />
        </section>

        <aside className="grid content-start gap-6">
          <section className="card p-5">
            <h2 className="mb-3 text-lg font-semibold">Dettagli</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-ink-soft">Platforms</dt>
              <dd className="flex flex-wrap gap-1">{t.platforms.length ? t.platforms.map((p) => <Tag key={p}>{PLATFORM_LABEL[p]}</Tag>) : '—'}</dd>
              <dt className="text-ink-soft">Grid</dt>
              <dd className="tabular-nums">
                {s.columns} × {s.rows}
              </dd>
              <dt className="text-ink-soft">Margin / gap</dt>
              <dd className="tabular-nums">
                {s.margin} / {s.gap} px
              </dd>
              <dt className="text-ink-soft">Label / header / footer</dt>
              <dd className="tabular-nums">
                {s.labelHeight} / {s.headerHeight} / {s.footerHeight} px
              </dd>
            </dl>
          </section>
          <section className="card p-5">
            <h2 className="mb-3 text-lg font-semibold">Cells</h2>
            <ol className="grid gap-1.5 text-sm">
              {t.cells.map((c) => (
                <li key={c.index} className="flex items-baseline gap-2">
                  <span className="w-16 shrink-0 font-bold text-deep-purple">{c.code}</span>
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="text-xs text-ink-soft tabular-nums">
                    {c.rect.x},{c.rect.y}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <RecentTemplates limit={5} />
        </aside>
      </div>
    </>
  )
}

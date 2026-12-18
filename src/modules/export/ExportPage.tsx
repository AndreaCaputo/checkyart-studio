import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, FileArchive, Package, Scissors, Settings2, Sparkles, Wand2 } from 'lucide-react'
import { db } from '@/db/db'
import { ordersRepo } from '@/db/repos'
import { saveFile } from '@/db/files'
import { PLATFORMS, PLATFORM_LABEL, type Platform, type SliceSet } from '@/db/types'
import { downloadBlob, formatBytes, formatDate } from '@/lib/download'
import { Button } from '@/ui/Button'
import { Checkbox } from '@/ui/Field'
import { EmptyState, StatusPill, Tag, Thumb } from '@/ui/misc'
import { PageHeader } from '@/ui/PageHeader'
import { useToast } from '@/ui/Toast'
import { assetTypeLabel, getExportSpecs } from './platformSpecs'
import { planExport, summarize, zipFileName } from './exportPlan'
import { useNaming } from './namingSettings'
import { NamingEditor } from './NamingEditor'
import { buildZip, generateFiles, type GeneratedFile } from './render'
import { FileCard } from './components'

export function ExportPage() {
  const [params] = useSearchParams()
  const setId = params.get('set')
  return setId ? <ExportWorkspace setId={setId} /> : <SetPicker />
}

/* ---------------- No ?set: pick a recent slice set ---------------- */

function SetPicker() {
  const sets = useLiveQuery(async () => {
    const list = await db.sliceSets.orderBy('createdAt').reverse().limit(24).toArray()
    const orderIds = [...new Set(list.map((s) => s.orderId).filter((x): x is string => !!x))]
    const orders = await db.orders.bulkGet(orderIds)
    const byId = new Map(orders.filter((o) => !!o).map((o) => [o!.id, o!]))
    return list.map((s) => ({ set: s, order: s.orderId ? byId.get(s.orderId) : undefined }))
  })
  return (
    <>
      <PageHeader
        eyebrow="Toolbox · Step 3"
        title="Export & Packager"
        description="Scegli un set di ritagli: l'app crea tutti i formati per Twitch, Discord e YouTube e li impacchetta in uno ZIP pronto per il cliente."
      />
      {sets === undefined ? null : sets.length === 0 ? (
        <EmptyState
          icon={Scissors}
          title="Nessun set di ritagli"
          description="Prima ritaglia la tavola con l'Auto-Slicer: i ritagli salvati compaiono qui."
          action={
            <Link to="/toolbox/slicer">
              <Button icon={<Scissors className="size-4" />}>Apri Auto-Slicer</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sets.map(({ set, order }) => (
            <Link key={set.id} to={`/toolbox/export?set=${set.id}`} className="card p-4 flex gap-4 items-center hover:shadow-lg hover:-translate-y-0.5 transition-all">
              <div className="grid grid-cols-2 gap-1 shrink-0">
                {set.items.slice(0, 4).map((i) => (
                  <Thumb key={i.fileId} fileId={i.fileId} className="size-9" />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold truncate">{set.clientName || 'Senza cliente'}</p>
                <p className="text-xs text-ink-soft">
                  {set.items.length} asset · {formatDate(set.createdAt)}
                </p>
                {order && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Tag tone="plain">{order.code}</Tag>
                    <StatusPill status={order.status} />
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}

/* ---------------- Workspace for one slice set ---------------- */

interface ZipResult {
  blob: Blob
  name: string
  fileId: string
}

function ExportWorkspace({ setId }: { setId: string }) {
  const toast = useToast()
  const navigate = useNavigate()
  // Set + order in one query: platforms are never planned before the order is known.
  const data = useLiveQuery(async () => {
    const s = await db.sliceSets.get(setId)
    const o = s?.orderId ? await db.orders.get(s.orderId) : undefined
    return { set: s ?? null, order: o ?? null }
  }, [setId])
  const set = data?.set
  const order = data?.order
  const specs = useLiveQuery(() => getExportSpecs(), [])
  const naming = useNaming()

  const orderPlatforms = order?.platforms?.length ? order.platforms : undefined
  const [manualPlatforms, setManualPlatforms] = useState<Platform[]>(['twitch'])
  const platforms = orderPlatforms ?? manualPlatforms

  const [results, setResults] = useState<GeneratedFile[]>([])
  const [zip, setZip] = useState<ZipResult>()
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null)
  const [showNaming, setShowNaming] = useState(false)
  const cancelRef = useRef({ cancelled: false })

  const plan = useMemo(
    () =>
      set && specs && naming
        ? planExport({ clientName: set.clientName, masterSize: set.masterSize, items: set.items, platforms, specs, naming })
        : [],
    [set, specs, naming, platforms],
  )
  const summary = useMemo(() => (set && specs ? summarize(set.items, platforms, specs) : []), [set, specs, platforms])

  // Any change in what would be generated invalidates the previous results.
  const planSignature = plan.map((p) => p.zipPath + p.size.label).join('|')
  const sigRef = useRef(planSignature)
  sigRef.current = planSignature
  useEffect(() => {
    setResults([])
    setZip(undefined)
  }, [planSignature])
  useEffect(() => () => void (cancelRef.current.cancelled = true), [])

  if (data === undefined || set === undefined || specs === undefined || naming === undefined) return <p className="text-ink-soft">Caricamento…</p>
  if (set === null)
    return (
      <EmptyState
        icon={Package}
        title="Set non trovato"
        description="Questo set di ritagli non esiste più."
        action={
          <Link to="/toolbox/export">
            <Button variant="secondary">Scegli un altro set</Button>
          </Link>
        }
      />
    )

  const assetFiles = plan.filter((p) => p.kind === 'asset').length
  const busy = progress !== null

  async function run(s: SliceSet) {
    if (!plan.length) return
    cancelRef.current = { cancelled: false }
    const startSig = planSignature
    setResults([])
    setZip(undefined)
    setProgress({ done: 0, total: plan.length, label: 'Preparazione…' })
    try {
      const files = await generateFiles(
        plan,
        (done, total, cur) => setProgress({ done, total, label: cur.fileName }),
        cancelRef.current,
      )
      if (cancelRef.current.cancelled) return
      if (sigRef.current !== startSig) return toast('Impostazioni cambiate durante la generazione: rigenera', 'error')
      setResults(files)
      setProgress({ done: plan.length, total: plan.length, label: 'Creazione ZIP…' })
      const blob = await buildZip(files)
      const name = zipFileName(s.clientName)
      const fileId = await saveFile(blob, 'export', name)
      if (s.orderId) await ordersRepo.addGeneratedFiles(s.orderId, [fileId])
      setZip({ blob, name, fileId })
      const big = files.filter((f) => f.tooBig).length
      toast(
        big ? `Export pronto, ma ${big} file superano il limite di peso` : `Export pronto: ${files.length} file, ZIP salvato${s.orderId ? " nell'ordine" : ''}`,
        big ? 'error' : 'success',
      )
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Errore durante la generazione', 'error')
    } finally {
      setProgress(null)
    }
  }

  const grouped = [
    ...platforms.map((p) => ({ key: p, title: PLATFORM_LABEL[p], files: results.filter((r) => r.platform === p) })),
    { key: 'preview', title: 'Preview (master)', files: results.filter((r) => r.kind === 'preview') },
  ].filter((g) => g.files.length)
  const tooBig = results.filter((r) => r.tooBig)
  const canComplete = order && !['completed', 'delivered', 'archived'].includes(order.status)

  return (
    <>
      <Link to="/toolbox/export" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft hover:text-deep-purple mb-4 min-h-11">
        <ArrowLeft className="size-4" /> Tutti i set
      </Link>
      <PageHeader
        eyebrow={order ? `Export · ${order.code}` : 'Export & Packager'}
        title={set.clientName || 'Export'}
        description={`${set.items.length} asset ritagliati (master ${set.masterSize}px). Vengono generati solo i formati delle piattaforme richieste.`}
        actions={
          <Button
            size="lg"
            icon={<Wand2 className="size-5" />}
            disabled={busy || assetFiles === 0}
            onClick={() => run(set)}
          >
            {results.length ? 'Regenerate' : 'Generate files'}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] items-start">
        {/* ---- Left column: platforms, summary, naming ---- */}
        <aside className="grid gap-4 lg:sticky lg:top-6">
          <section className="card p-5 grid gap-3">
            <h2 className="font-display text-lg font-semibold">Platforms</h2>
            {orderPlatforms ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {orderPlatforms.map((p) => (
                    <Tag key={p}>{PLATFORM_LABEL[p]}</Tag>
                  ))}
                </div>
                <p className="text-xs text-ink-soft">
                  Dall'ordine{' '}
                  <Link className="font-semibold text-deep-purple underline" to={`/commissions/${order!.id}`}>
                    {order!.code}
                  </Link>
                  . Per cambiarle modifica l'ordine.
                </p>
              </>
            ) : (
              <div className="grid gap-2">
                {PLATFORMS.map((p) => (
                  <Checkbox
                    key={p}
                    label={PLATFORM_LABEL[p]}
                    checked={manualPlatforms.includes(p)}
                    onChange={(v) => !busy && setManualPlatforms((cur) => (v ? PLATFORMS.filter((x) => x === p || cur.includes(x)) : cur.filter((x) => x !== p)))}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="card p-5 grid gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Summary</h2>
              <Link to="/settings" className="text-xs font-semibold text-deep-purple inline-flex items-center gap-1 min-h-11" title="Modifica formati in Settings">
                <Settings2 className="size-3.5" /> Formati
              </Link>
            </div>
            {summary.length === 0 && <p className="text-sm text-ink-soft">Seleziona almeno una piattaforma.</p>}
            {summary.map((s) => (
              <div key={s.platform} className="rounded-2xl bg-canvas p-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold">{PLATFORM_LABEL[s.platform]}</span>
                  <span className="text-sm font-semibold text-deep-purple tabular-nums">{s.total} file</span>
                </div>
                <ul className="mt-1 text-xs text-ink-soft grid gap-0.5">
                  {s.rows.map((r) => (
                    <li key={r.assetType}>
                      {assetTypeLabel(s.platform, r.assetType)}: {r.assets} × {r.sizes.length} ({r.sizes.join(' / ')} px) = {r.files}
                      {r.maxFileKB ? ` · max ${r.maxFileKB} KB` : ''}
                    </li>
                  ))}
                  {s.missing.map((m) => (
                    <li key={m} className="text-peach-ink">
                      Nessun formato {m} definito: salto
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="text-sm">
              Totale: <strong className="tabular-nums">{assetFiles}</strong> file + {set.items.length} preview
            </p>
          </section>

          <section className="card p-5 grid gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">Naming</h2>
              <Button variant="ghost" disabled={busy} onClick={() => setShowNaming((v) => !v)}>
                {showNaming ? 'Chiudi' : 'Edit'}
              </Button>
            </div>
            <code className="text-xs bg-canvas rounded-xl px-3 py-2 break-all">{naming.emote}.png</code>
            <code className="text-xs bg-canvas rounded-xl px-3 py-2 break-all">{naming.badge}.png</code>
            {showNaming && <NamingEditor value={naming} clientName={set.clientName} disabled={busy} />}
          </section>
        </aside>

        {/* ---- Right column: progress, results ---- */}
        <div className="grid gap-5 min-w-0">
          {progress && (
            <div className="card p-5" role="status" aria-live="polite">
              <div className="flex justify-between text-sm mb-2">
                <span className="font-semibold truncate">{progress.label}</span>
                <span className="tabular-nums text-ink-soft">
                  {progress.done}/{progress.total}
                </span>
              </div>
              <div className="h-3 rounded-full bg-lavender-light overflow-hidden">
                <div className="h-full bg-deep-purple transition-all" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
              </div>
              <Button variant="ghost" className="mt-3" onClick={() => (cancelRef.current.cancelled = true)}>
                Cancel
              </Button>
            </div>
          )}

          {!progress && results.length === 0 && (
            <div className="card p-6">
              <h2 className="font-display text-xl font-semibold mb-1">Pronto per generare</h2>
              <p className="text-sm text-ink-soft mb-4">
                Ridimensionamento in alta qualità (dimezzamenti progressivi), trasparenza preservata. Ecco i file che verranno creati:
              </p>
              <ul className="grid gap-1 text-xs text-ink-soft max-h-72 overflow-auto font-mono">
                {plan.map((p) => (
                  <li key={p.key} className="break-all">
                    {p.zipPath}
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 mt-5">
                {set.items.map((i) => (
                  <Thumb key={i.fileId} fileId={i.fileId} className="aspect-square w-full" alt={i.name} />
                ))}
              </div>
            </div>
          )}

          {results.length > 0 && (
            <div className="card p-5 flex flex-col sm:flex-row sm:items-center gap-4 bg-mint/40">
              <CheckCircle2 className="size-8 text-mint-ink shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold">{results.length} file generati</p>
                <p className="text-xs text-ink-soft break-all">
                  {zip ? `${zip.name} · ${formatBytes(zip.blob.size)} · salvato${set.orderId ? " e collegato all'ordine" : ' in archivio'}` : 'ZIP in preparazione…'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button icon={<FileArchive className="size-4" />} disabled={!zip} onClick={() => zip && downloadBlob(zip.blob, zip.name)}>
                  Download ZIP
                </Button>
                <Button variant="secondary" icon={<Sparkles className="size-4" />} onClick={() => navigate(`/toolbox/preview?set=${set.id}`)}>
                  Create Preview
                </Button>
                {canComplete && (
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      await ordersRepo.setStatus(order!.id, 'completed')
                      toast(`${order!.code} segnato come Completed`)
                    }}
                  >
                    Mark as Completed
                  </Button>
                )}
              </div>
            </div>
          )}

          {tooBig.length > 0 && (
            <div className="rounded-2xl border border-rose bg-rose/40 p-4 text-sm flex gap-3">
              <AlertTriangle className="size-5 text-rose-ink shrink-0" />
              <p>
                <strong>{tooBig.length} file</strong> superano il peso massimo della piattaforma ({tooBig.map((f) => f.fileName).join(', ')}).
                La piattaforma potrebbe rifiutarli.
              </p>
            </div>
          )}

          {grouped.map((g) => (
            <section key={g.key} className="grid gap-3">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display text-2xl font-semibold">{g.title}</h2>
                <span className="text-sm text-ink-soft">{g.files.length} file</span>
              </div>
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 xl:grid-cols-4">
                {g.files.map((f) => (
                  <FileCard key={f.key} file={f} onDownload={(x) => downloadBlob(x.blob, x.fileName)} />
                ))}
              </div>
            </section>
          ))}
          {results.length > 0 && (
            <p className="text-xs text-ink-soft flex items-center gap-1">
              <Download className="size-3.5" /> Ogni file si scarica anche singolarmente con l'icona accanto al nome.
            </p>
          )}
        </div>
      </div>
    </>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, FileArchive, Package, Scissors, Settings2, Sparkles, Wand2 } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { ordersRepo, sliceSetsRepo } from '@/db/repos'
import { saveFile } from '@/db/files'
import { PLATFORMS, PLATFORM_LABEL, isNativeType, type Platform, type SliceSet } from '@/db/types'
import { downloadBlob, formatBytes, formatDate } from '@/lib/download'
import { packageEntries } from '@/lib/packageZip'
import { orderPackages, packageFileCount } from '@/lib/serviceOptions'
import { Button } from '@/ui/Button'
import { Checkbox, Field, Select } from '@/ui/Field'
import { EmptyState, StatusPill, Tag, Thumb } from '@/ui/misc'
import { PageHeader } from '@/ui/PageHeader'
import { useToast } from '@/ui/Toast'
import { TWITCH_PANEL_WIDTH, assetTypeLabel, getExportSpecs, nativeTypeLabel } from './platformSpecs'
import { extrasRoot, outdatedSlices, planExport, summarize, summarizeNative, zipFileName } from './exportPlan'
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
  const { t, tp } = useT()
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
        eyebrow={t('export.picker.eyebrow')}
        title={t('export.title')}
        description={t('export.picker.description')}
      />
      {sets === undefined ? null : sets.length === 0 ? (
        <EmptyState
          icon={Scissors}
          title={t('export.picker.emptyTitle')}
          description={t('export.picker.emptyDescription')}
          action={
            <Link to="/toolbox/slicer">
              <Button icon={<Scissors className="size-4" />}>{t('export.picker.openSlicer')}</Button>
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
                <p className="font-semibold truncate">{set.clientName || t('export.picker.noClient')}</p>
                <p className="text-xs text-ink-soft">
                  {tp('export.picker.assets', set.items.length)} · {formatDate(set.createdAt)}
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
  const { t, tp } = useT()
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

  const packages = order ? orderPackages(order) : []
  const extraPaths = set ? packageEntries(packages, extrasRoot(set.clientName)).map((e) => e.path) : []

  // Any change in what would be generated invalidates the previous results.
  // A string on purpose: the order object is new after every save, its content may not be.
  const planSignature = [
    ...plan.map((p) => p.zipPath + p.size.label),
    ...packages.map((p) => JSON.stringify([p.name, p.files.map((f) => [f.fileId, f.name])])),
  ].join('|')
  const sigRef = useRef(planSignature)
  sigRef.current = planSignature
  useEffect(() => {
    setResults([])
    setZip(undefined)
  }, [planSignature])
  useEffect(() => () => void (cancelRef.current.cancelled = true), [])

  if (data === undefined || set === undefined || specs === undefined || naming === undefined) return <p className="text-ink-soft">{t('common.loading')}</p>
  if (set === null)
    return (
      <EmptyState
        icon={Package}
        title={t('export.notFound.title')}
        description={t('export.notFound.description')}
        action={
          <Link to="/toolbox/export">
            <Button variant="secondary">{t('export.notFound.action')}</Button>
          </Link>
        }
      />
    )

  const assetFiles = plan.filter((p) => p.kind !== 'preview').length
  const previewFiles = plan.length - assetFiles
  // Platforms only matter for emotes and badges; an empty set keeps showing them.
  const nativeOnly = set.items.length > 0 && set.items.every((i) => isNativeType(i.assetType))
  const nativeSummary = summarizeNative(set.items)
  const twitchAssets = set.items.filter((i) => i.assetType === 'twitch')
  const outdated = outdatedSlices(set.items, order)
  const busy = progress !== null

  async function run(s: SliceSet) {
    if (!plan.length) return
    cancelRef.current = { cancelled: false }
    const startSig = planSignature
    setResults([])
    setZip(undefined)
    setProgress({ done: 0, total: plan.length, label: t('export.progress.preparing') })
    try {
      const files = await generateFiles(
        plan,
        (done, total, cur) => setProgress({ done, total, label: cur.fileName }),
        cancelRef.current,
      )
      if (cancelRef.current.cancelled) return
      if (sigRef.current !== startSig) return toast(t('export.toast.settingsChanged'), 'error')
      setResults(files)
      setProgress({ done: plan.length, total: plan.length, label: t('export.progress.zip') })
      const { blob, missing } = await buildZip(files, { packages, root: extrasRoot(s.clientName) })
      if (sigRef.current !== startSig) return toast(t('export.toast.settingsChanged'), 'error')
      if (missing.length) toast(t('export.toast.packageMissing', { files: missing.join(', ') }), 'error')
      const name = zipFileName(s.clientName)
      const fileId = await saveFile(blob, 'export', name)
      if (s.orderId) await ordersRepo.addGeneratedFiles(s.orderId, [fileId])
      setZip({ blob, name, fileId })
      const big = files.filter((f) => f.tooBig).length
      toast(
        big
          ? tp('export.toast.readyBig', big)
          : tp(s.orderId ? 'export.toast.readyOrder' : 'export.toast.ready', files.length),
        big ? 'error' : 'success',
      )
    } catch (e) {
      toast(e instanceof Error ? e.message : t('export.toast.genError'), 'error')
    } finally {
      setProgress(null)
    }
  }

  const grouped = [
    ...platforms.map((p) => ({ key: p, title: PLATFORM_LABEL[p], files: results.filter((r) => r.platform === p) })),
    ...nativeSummary.map((n) => ({
      key: `native:${n.assetType}`,
      title: nativeTypeLabel(n.assetType),
      files: results.filter((r) => r.kind === 'native' && r.assetType === n.assetType),
    })),
    { key: 'preview', title: t('export.preview.groupTitle'), files: results.filter((r) => r.kind === 'preview') },
  ].filter((g) => g.files.length)
  const tooBig = results.filter((r) => r.tooBig)
  const canComplete = order && !['completed', 'delivered', 'archived'].includes(order.status)

  return (
    <>
      <Link to="/toolbox/export" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft hover:text-deep-purple mb-4 min-h-11">
        <ArrowLeft className="size-4" /> {t('export.back')}
      </Link>
      <PageHeader
        eyebrow={order ? t('export.header.eyebrow', { code: order.code }) : t('export.title')}
        title={set.clientName || t('export.header.fallbackTitle')}
        description={
          nativeOnly
            ? tp('export.header.descriptionNative', set.items.length)
            : t('export.header.description', { n: set.items.length, size: set.masterSize })
        }
        actions={
          <Button
            size="lg"
            icon={<Wand2 className="size-5" />}
            disabled={busy || assetFiles === 0}
            onClick={() => run(set)}
          >
            {results.length ? t('export.action.regenerate') : t('export.action.generate')}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] items-start">
        {/* ---- Left column: platforms, summary, naming ---- */}
        <aside className="grid gap-4 lg:sticky lg:top-6">
          {!nativeOnly && (
            <section className="card p-5 grid gap-3">
              <h2 className="font-display text-lg font-semibold">{t('export.platforms.title')}</h2>
              {orderPlatforms ? (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {orderPlatforms.map((p) => (
                      <Tag key={p}>{PLATFORM_LABEL[p]}</Tag>
                    ))}
                  </div>
                  <p className="text-xs text-ink-soft">
                    {t('export.platforms.fromOrder')}{' '}
                    <Link className="font-semibold text-deep-purple underline" to={`/commissions/${order!.id}`}>
                      {order!.code}
                    </Link>
                    {t('export.platforms.changeHint')}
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
          )}

          {twitchAssets.length > 0 && (
            <section className="card p-5 grid gap-3">
              <h2 className="font-display text-lg font-semibold">{t('export.native.twitch')}</h2>
              {twitchAssets.map((i) => (
                <Field key={i.fileId} label={i.name || i.code}>
                  <Select value={i.panel ? 'panel' : 'original'} disabled={busy} onChange={(e) => sliceSetsRepo.setPanel(set.id, i.fileId, e.target.value === 'panel')}>
                    <option value="original">{t('export.native.original')}</option>
                    <option value="panel">{t('export.native.panel', { px: TWITCH_PANEL_WIDTH })}</option>
                  </Select>
                </Field>
              ))}
              <p className="text-xs text-ink-soft">{t('export.native.panelHint')}</p>
            </section>
          )}

          <section className="card p-5 grid gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">{t('export.summary.title')}</h2>
              <Link to="/settings?tab=export&open=formats" className="text-xs font-semibold text-deep-purple inline-flex items-center gap-1 min-h-11" title={t('export.summary.formatsLinkTitle')}>
                <Settings2 className="size-3.5" /> {t('export.summary.formatsLink')}
              </Link>
            </div>
            {!nativeOnly && summary.length === 0 && <p className="text-sm text-ink-soft">{t('export.summary.noPlatform')}</p>}
            {!nativeOnly && summary.map((s) => (
              <div key={s.platform} className="rounded-2xl bg-canvas p-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold">{PLATFORM_LABEL[s.platform]}</span>
                  <span className="text-sm font-semibold text-deep-purple tabular-nums">{tp('export.summary.fileCount', s.total)}</span>
                </div>
                <ul className="mt-1 text-xs text-ink-soft grid gap-0.5">
                  {s.rows.map((r) => (
                    <li key={r.assetType}>
                      {t('export.summary.row', {
                        label: assetTypeLabel(s.platform, r.assetType),
                        assets: r.assets,
                        count: r.sizes.length,
                        sizes: r.sizes.join(' / '),
                        files: r.files,
                      })}
                      {r.maxFileKB ? t('export.summary.maxKB', { kb: r.maxFileKB }) : ''}
                    </li>
                  ))}
                  {s.missing.map((m) => (
                    <li key={m} className="text-peach-ink">
                      {t('export.summary.missing', { type: m })}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {nativeSummary.map((n) => (
              <div key={n.assetType} className="rounded-2xl bg-canvas p-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold">{nativeTypeLabel(n.assetType)}</span>
                  <span className="text-sm font-semibold text-deep-purple tabular-nums">{tp('export.summary.fileCount', n.files)}</span>
                </div>
                <p className="mt-1 text-xs text-ink-soft">{t('export.native.summary')}</p>
              </div>
            ))}
            <p className="text-sm">
              {t('export.summary.total')}{' '}
              {nativeOnly ? (
                <strong className="tabular-nums">{tp('export.summary.fileCount', assetFiles)}</strong>
              ) : (
                <>
                  <strong className="tabular-nums">{assetFiles}</strong> {t('export.summary.totalRest', { n: previewFiles })}
                </>
              )}
            </p>
          </section>

          {packages.length > 0 && (
            <section className="card p-5 grid gap-3">
              <h2 className="font-display text-lg font-semibold">{t('export.packages.title')}</h2>
              <ul className="grid gap-2">
                {packages.map((p, i) => (
                  <li key={`${p.packageId}:${i}`} className="flex items-baseline justify-between gap-3 rounded-2xl bg-canvas p-3">
                    <span className="min-w-0 break-words font-semibold">{p.name}</span>
                    <span className="shrink-0 text-sm font-semibold text-deep-purple tabular-nums">
                      {tp('export.summary.fileCount', packageFileCount([p]))}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ink-soft">{t('export.packages.hint')}</p>
            </section>
          )}

          <section className="card p-5 grid gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">{t('export.naming.title')}</h2>
              <Button variant="ghost" disabled={busy} onClick={() => setShowNaming((v) => !v)}>
                {showNaming ? t('common.close') : t('export.naming.edit')}
              </Button>
            </div>
            <code className="text-xs bg-canvas rounded-xl px-3 py-2 break-all">{naming.emote}.png</code>
            <code className="text-xs bg-canvas rounded-xl px-3 py-2 break-all">{naming.badge}.png</code>
            {showNaming && <NamingEditor value={naming} clientName={set.clientName} disabled={busy} />}
          </section>
        </aside>

        {/* ---- Right column: progress, results ---- */}
        <div className="grid gap-5 min-w-0">
          {order && outdated.length > 0 && (
            <div className="rounded-2xl bg-butter/60 p-4 text-sm text-butter-ink flex gap-3">
              <AlertTriangle className="size-5 shrink-0" />
              <div className="grid gap-1">
                <p>{t('export.outdated.body', { names: outdated.map((i) => i.name || i.code).join(', ') })}</p>
                <Link to={`/toolbox/slicer?order=${order.id}`} className="inline-flex items-center gap-1 min-h-11 font-semibold underline">
                  <Scissors className="size-4" /> {t('export.outdated.action')}
                </Link>
              </div>
            </div>
          )}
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
                {t('export.progress.cancel')}
              </Button>
            </div>
          )}

          {!progress && results.length === 0 && (
            <div className="card p-6">
              <h2 className="font-display text-xl font-semibold mb-1">{t('export.ready.title')}</h2>
              <p className="text-sm text-ink-soft mb-4">
                {t(nativeOnly ? 'export.ready.descriptionNative' : 'export.ready.description')}
              </p>
              <ul className="grid gap-1 text-xs text-ink-soft max-h-72 overflow-auto font-mono">
                {plan.map((p) => (
                  <li key={p.key} className="break-all">
                    {p.zipPath}
                  </li>
                ))}
                {extraPaths.map((path) => (
                  <li key={path} className="break-all">
                    {path}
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
            <div className="card p-5 flex flex-wrap items-center gap-4 bg-mint/40">
              <CheckCircle2 className="size-8 text-mint-ink shrink-0" />
              <div className="flex-1 basis-60 min-w-0">
                <p className="font-semibold">{tp('export.done.title', results.length)}</p>
                <p className="text-xs text-ink-soft break-all">
                  {zip
                    ? `${zip.name} · ${formatBytes(zip.blob.size)} · ${set.orderId ? t('export.done.savedOrder') : t('export.done.savedArchive')}`
                    : t('export.done.zipPending')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button icon={<FileArchive className="size-4" />} disabled={!zip} onClick={() => zip && downloadBlob(zip.blob, zip.name)}>
                  {t('export.done.downloadZip')}
                </Button>
                <Button variant="secondary" icon={<Sparkles className="size-4" />} onClick={() => navigate(`/toolbox/preview?set=${set.id}`)}>
                  {t('export.done.createPreview')}
                </Button>
                {canComplete && (
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      await ordersRepo.setStatus(order!.id, 'completed')
                      toast(t('export.done.markedCompleted', { code: order!.code }))
                    }}
                  >
                    {t('export.done.markCompleted')}
                  </Button>
                )}
              </div>
            </div>
          )}

          {tooBig.length > 0 && (
            <div className="rounded-2xl border border-rose bg-rose/40 p-4 text-sm flex gap-3">
              <AlertTriangle className="size-5 text-rose-ink shrink-0" />
              <p>
                <strong>{tp('export.tooBig.count', tooBig.length)}</strong>{' '}
                {tp('export.tooBig.rest', tooBig.length, { files: tooBig.map((f) => f.fileName).join(', ') })} {t('export.tooBig.warn')}
              </p>
            </div>
          )}

          {grouped.map((g) => (
            <section key={g.key} className="grid gap-3">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display text-2xl font-semibold">{g.title}</h2>
                <span className="text-sm text-ink-soft">{tp('export.summary.fileCount', g.files.length)}</span>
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
              <Download className="size-3.5" /> {t('export.done.singleDownloadHint')}
            </p>
          )}
        </div>
      </div>
    </>
  )
}

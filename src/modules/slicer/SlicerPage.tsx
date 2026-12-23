import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, CheckCircle2, Cpu, Grid3x3, ImageUp, Loader2, Play, RefreshCw, Replace, ScanSearch, Sparkles } from 'lucide-react'
import { db } from '@/db/db'
import { useT } from '@/i18n'
import { saveFile } from '@/db/files'
import { sliceSetsRepo } from '@/db/repos'
import { isNativeType, type Template } from '@/db/types'
import { Button } from '@/ui/Button'
import { Field, Input } from '@/ui/Field'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { PageHeader } from '@/ui/PageHeader'
import { Tag, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { useBlobUrl } from '@/ui/useFileUrl'
import { createSlicerEngine, type SlicerEngine } from '@/workers/slicerEngine'
import { gridRects, marginSampleRects, matchByAspect, parseHex, scaleRect, sliceFileName, verifyBackground, type BackgroundVerdict, type GridSpec } from './core'
import type { CellJob, CellResult } from './pipeline'
import { AdjustModal, type CellPatch } from './AdjustModal'
import { CropGrid, GridControls, RecentSets, SettingsCard, TemplatePickerModal } from './parts'
import { RectEditor } from './RectEditor'
import {
  DEFAULT_SETTINGS,
  cellsFromGrid,
  cellsFromTemplate,
  defaultGrid,
  detectOptions,
  exportableCells,
  canvasMismatch,
  isNativeOrder,
  linkableLines,
  linkToLine,
  resolveAssetType,
  cellAssetType,
  sliceItem,
  type CellState,
  type SlicerSettings,
} from './session'

interface Source {
  file: File
  width: number
  height: number
}

type TemplateOrigin = 'param' | 'order' | 'auto' | 'picker'

interface AutoMatch {
  templateId: string
  verdict: BackgroundVerdict
  scale: number
  candidates: number
}

const STEP = 'grid place-items-center size-8 rounded-full bg-deep-purple text-on-accent text-sm font-bold shrink-0'

export function SlicerPage() {
  const { t: tr, tp } = useT()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const templateParam = params.get('template')
  const orderParam = params.get('order')

  /* ---------- data ---------- */
  const templates = useLiveQuery(() => db.templates.orderBy('createdAt').reverse().toArray(), [])
  const [templateId, setTemplateId] = useState<string | null>(templateParam)
  const [origin, setOrigin] = useState<TemplateOrigin | null>(templateParam ? 'param' : null)
  const [manual, setManual] = useState(false)
  const template: Template | undefined = templates?.find((t) => t.id === templateId)

  const orderId = orderParam ?? template?.orderId
  const orderRow = useLiveQuery(async () => (orderId ? ((await db.orders.get(orderId)) ?? null) : null), [orderId])
  const order = orderRow ?? undefined
  const orderLoading = !!orderId && (orderRow === undefined || (!!orderRow && orderRow.id !== orderId))
  const client = useLiveQuery(() => (order ? db.clients.get(order.clientId) : undefined), [order?.clientId])

  // ?order=ID → latest template of that order
  useEffect(() => {
    if (!orderParam || templateParam || !templates || templateId) return
    const own = templates.filter((t) => t.orderId === orderParam)
    if (own.length) {
      setTemplateId(own[0].id) // list is newest first
      setOrigin('order')
    }
  }, [orderParam, templateParam, templates, templateId])

  /* ---------- source image + engine ---------- */
  const [source, setSource] = useState<Source | null>(null)
  const sourceUrl = useBlobUrl(source?.file)
  const engineRef = useRef<SlicerEngine | null>(null)
  const [engineKind, setEngineKind] = useState<'worker' | 'main' | null>(null)
  const [loading, setLoading] = useState(false)
  const [autoMatch, setAutoMatch] = useState<AutoMatch | null>(null)
  const [transparency, setTransparency] = useState<number | null>(null)

  useEffect(() => () => engineRef.current?.dispose(), [])

  const onUpload = async (file: File) => {
    setLoading(true)
    try {
      engineRef.current?.dispose()
      engineRef.current = null
      const { engine, width, height } = await createSlicerEngine(file)
      engineRef.current = engine
      setEngineKind(engine.kind)
      setSource({ file, width, height })
      setTransparency(null)
      setAutoMatch(null)
      setLastRun(null)
      // A finished illustration must not be matched to someone else's board by its proportions.
      const finished = !templateId && isNativeOrder(orderParam ? await db.orders.get(orderParam) : undefined)
      if (!finished && origin !== 'param' && origin !== 'order' && origin !== 'picker') await autoDetect(engine, width, height)
    } catch (e) {
      toast(tr('slicer.page.imgReadFail', { message: e instanceof Error ? e.message : String(e) }), 'error')
    } finally {
      setLoading(false)
    }
  }

  /** Convenience auto-detect: aspect ratio (±0.5%, uniform scale) + margin background colour. */
  const autoDetect = async (engine: SlicerEngine, w: number, h: number) => {
    const all = await db.templates.orderBy('createdAt').reverse().toArray()
    const candidates = matchByAspect(w, h, all).slice(0, 6)
    let best: AutoMatch | null = null
    let fallback: AutoMatch | null = null
    for (const c of candidates) {
      const t = c.template
      const rects = marginSampleRects(t.settings.canvasWidth, t.settings.canvasHeight, t.settings.margin).map((r) => scaleRect(r, c.scale))
      const samples = await engine.sample(rects)
      const bg = parseHex(t.settings.background) ?? [255, 255, 255]
      const verdict = verifyBackground(samples, bg)
      const m = { templateId: t.id, verdict, scale: c.scale, candidates: candidates.length }
      if (verdict === 'match') {
        best = m
        break
      }
      if (verdict === 'transparent' && !fallback) fallback = m
    }
    const pick = best ?? fallback
    setAutoMatch(pick ?? { templateId: '', verdict: 'mismatch', scale: 1, candidates: candidates.length })
    if (pick) {
      setTemplateId(pick.templateId)
      setOrigin('auto')
      setManual(false)
    } else {
      setManual(true)
    }
  }

  /* ---------- cells ---------- */
  const [grid, setGrid] = useState<GridSpec | null>(null)
  const [cells, setCells] = useState<CellState[]>([])
  const cellsRef = useRef(cells)
  cellsRef.current = cells
  const useGrid = manual || !template

  // The order has a template, but the upload is the finished artwork and not its board: keep it whole.
  useEffect(() => {
    if (!source || !template || orderLoading || origin === 'picker' || !isNativeOrder(order)) return
    setManual(canvasMismatch(source, template) > 0.005)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, template?.id, order?.id, orderLoading])

  const typeOf = useCallback((c: CellState) => cellAssetType(c.itemId, template, order), [template, order])
  const nativeOf = useCallback((c: CellState) => isNativeType(typeOf(c)), [typeOf])
  const allNative = cells.length > 0 && cells.every(nativeOf)

  useEffect(() => {
    if (!source || orderLoading) return
    if (!useGrid && template) {
      setCells(cellsFromTemplate(template, source.width, source.height, order))
    } else {
      const g = grid ?? defaultGrid(source.width, source.height, isNativeOrder(order))
      if (!grid) setGrid(g)
      setCells((prev) => cellsFromGrid(gridRects(source.width, source.height, g), prev, order))
    }
    setLastRun(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, template?.id, useGrid, grid, order?.id, orderLoading])

  // transparency check → recommend alpha mode / warn about flattened
  useEffect(() => {
    const engine = engineRef.current
    if (!engine || !cells.length) return
    let alive = true
    engine
      .transparency(cells.slice(0, 12).map((c) => c.rect))
      .then((vals) => alive && setTransparency(vals.length ? Math.max(...vals) : 0))
      .catch(() => alive && setTransparency(null))
    return () => {
      alive = false
    }
    // only when the cell layout changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells.length, source, template?.id, grid])

  /* ---------- settings + processing ---------- */
  const [settings, setSettings] = useState<SlicerSettings>(DEFAULT_SETTINGS)
  const [lastRun, setLastRun] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const tokens = useRef(new Map<number, number>())
  const settingsKey = JSON.stringify(settings)
  // A native cell needs another run only when its type changes, not when the detection settings do.
  const stale =
    (lastRun !== null && lastRun !== settingsKey && !allNative) || cells.some((c) => c.result && (c.result.mode === 'native') !== nativeOf(c))

  const runCells = useCallback(
    async (targets: CellState[], batch: boolean) => {
      const engine = engineRef.current
      if (!engine || !targets.length) return
      const mine = new Map<number, number>()
      for (const c of targets) {
        const t = (tokens.current.get(c.index) ?? 0) + 1
        tokens.current.set(c.index, t)
        mine.set(c.index, t)
      }
      const ids = new Set(targets.map((c) => c.index))
      setCells((cs) => cs.map((c) => (ids.has(c.index) ? { ...c, status: 'processing', error: undefined } : c)))
      if (batch) setProgress({ done: 0, total: targets.length })
      const file = source?.file
      const reuseFile = file?.type === 'image/png'
      const jobs: CellJob[] = targets.map((c) => ({
        index: c.index,
        rect: c.rect,
        crop: c.crop,
        zoom: c.zoom,
        offsetX: c.offsetX,
        offsetY: c.offsetY,
        ...(nativeOf(c) ? { native: true, reuseFile } : {}),
      }))
      const apply = (res: CellResult) => {
        if (tokens.current.get(res.index) !== mine.get(res.index)) return // superseded by a newer run
        const r = res.wholeFile ? { ...res, blob: file } : res
        setCells((cs) => cs.map((c) => (c.index === r.index ? { ...c, status: 'done', result: r } : c)))
      }
      try {
        await engine.process(jobs, { detect: detectOptions(settings, template), padding: settings.padding, masterSize: settings.masterSize, marginPct: settings.marginPct }, (r, done, total) => {
          apply(r)
          if (batch) setProgress({ done, total })
        })
        if (batch) setLastRun(settingsKey)
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        setCells((cs) => cs.map((c) => (ids.has(c.index) && c.status === 'processing' ? { ...c, status: 'error', error: msg } : c)))
        toast(tr('slicer.page.sliceError', { message: msg }), 'error')
      } finally {
        if (batch) setProgress(null)
      }
    },
    [settings, settingsKey, template, source, nativeOf, toast, tr],
  )

  const runAll = () => runCells(cellsRef.current, true)

  /* ---------- per-cell editing ---------- */
  const [adjusting, setAdjusting] = useState<number | null>(null)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const updateCell = (index: number, patch: Partial<CellState>, rerun = false) => {
    setCells((cs) => cs.map((c) => (c.index === index ? { ...c, ...patch } : c)))
    if (!rerun) return
    clearTimeout(timers.current.get(index))
    timers.current.set(
      index,
      setTimeout(() => {
        const c = cellsRef.current.find((x) => x.index === index)
        if (c) runCells([c], false)
      }, 300),
    )
  }

  const onAdjustChange = (index: number, patch: CellPatch) => {
    const geometric = 'rect' in patch || 'crop' in patch || 'zoom' in patch || 'offsetX' in patch || 'offsetY' in patch
    const hasResult = !!cellsRef.current.find((c) => c.index === index)?.result
    updateCell(index, patch, geometric && hasResult)
  }

  const onLink = (index: number, itemId: string) => {
    const line = order?.items.find((i) => i.id === itemId)
    const hasResult = !!cellsRef.current.find((c) => c.index === index)?.result
    // 'processing' right away: the type may change, so the old result must not be confirmed.
    updateCell(index, { ...(line ? linkToLine(line) : { itemId: undefined, tier: undefined }), ...(hasResult ? { status: 'processing' } : {}) }, hasResult)
  }

  /* ---------- confirm ---------- */
  const [clientName, setClientName] = useState('')
  const autoClient = template?.clientName || client?.name || ''
  useEffect(() => setClientName(autoClient), [autoClient])
  const [saving, setSaving] = useState(false)
  const ready = exportableCells(cells)
  const nativeReady = ready.filter(nativeOf).length
  const processed = cells.some((c) => c.result)
  const anyProcessing = cells.some((c) => c.status === 'processing')

  const confirm = async () => {
    if (!source || !ready.length) return
    setSaving(true)
    try {
      const items = []
      for (const c of ready) {
        const fileId = await saveFile(c.result!.blob!, 'slice', sliceFileName(c.code, c.name))
        items.push(sliceItem(c, fileId, typeOf(c)))
      }
      const sourceFileId = await saveFile(source.file, 'other')
      const set = await sliceSetsRepo.create({
        ...(order ? { orderId: order.id } : {}),
        ...(template && !useGrid ? { templateId: template.id } : {}),
        clientName: clientName.trim(),
        sourceFileId,
        masterSize: settings.masterSize,
        items,
      })
      toast(tp('slicer.page.saved', items.length), 'success')
      navigate(`/toolbox/export?set=${set.id}`)
    } catch (e) {
      toast(tr('slicer.page.saveFailed', { message: e instanceof Error ? e.message : String(e) }), 'error')
    } finally {
      setSaving(false)
    }
  }

  /* ---------- template choice ---------- */
  const [picking, setPicking] = useState(false)
  const pick = (t: Template | null) => {
    setPicking(false)
    if (t) {
      setTemplateId(t.id)
      setOrigin('picker')
      setManual(false)
    } else {
      setManual(true)
    }
  }

  const aspectWarning = useMemo(() => {
    if (!source || !template || useGrid) return null
    const e = canvasMismatch(source, template)
    return e > 0.005 ? tr('slicer.page.aspectWarning', { pct: (e * 100).toFixed(1) }) : null
  }, [source, template, useGrid, tr])

  const boardType = resolveAssetType(template, order)
  const adjustCell = adjusting !== null ? cells.find((c) => c.index === adjusting) : undefined
  const adjustPos = adjustCell ? cells.indexOf(adjustCell) : -1

  /* ---------- render ---------- */
  return (
    <div>
      <PageHeader
        eyebrow={tr('slicer.page.eyebrow')}
        title={tr('slicer.page.title')}
        description={tr('slicer.page.description')}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
        {/* 1 · template */}
        <section className="card p-5 grid gap-4 content-start">
          <div className="flex items-center gap-3">
            <span className={STEP}>1</span>
            <h2 className="font-display text-xl font-semibold">{tr('slicer.page.step1')}</h2>
          </div>
          {template && !useGrid ? (
            <div className="flex items-center gap-3">
              <Thumb fileId={template.pngFileId} className="size-20" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-deep-purple">{template.code}</p>
                <p className="font-semibold truncate">{template.name || tr('slicer.unnamed')}</p>
                <p className="text-xs text-ink-soft truncate">
                  {template.clientName || '—'} · {tp('slicer.cells', template.cells.length)} · {template.settings.canvasWidth}×{template.settings.canvasHeight}
                </p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {origin === 'auto' && <Tag tone="mint">{tr('slicer.page.tagAuto')}</Tag>}
                  {origin === 'order' && order && <Tag tone="sky">{tr('slicer.page.tagFrom', { code: order.code })}</Tag>}
                  <Tag tone={boardType === 'badge' ? 'butter' : 'lavender'}>{tr(`slicer.type.${boardType}`)}</Tag>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl bg-butter/50 p-3">
              <Grid3x3 className="size-5 text-butter-ink shrink-0 mt-0.5" />
              <p className="text-sm text-butter-ink">
                <b>{tr('slicer.page.manualGridLabel')}</b> {templates?.length ? tr('slicer.page.manualChoose') : tr('slicer.page.manualNone')}
              </p>
            </div>
          )}
          {autoMatch && origin === 'auto' && template && (
            <p className="text-xs text-ink-soft">
              {tr(autoMatch.verdict === 'match' ? 'slicer.page.autoMatched' : 'slicer.page.autoMatchedTransparent', { scale: Math.round(autoMatch.scale * 100) })}
            </p>
          )}
          {autoMatch && !autoMatch.templateId && (
            <p className="text-xs text-ink-soft">
              {autoMatch.candidates ? tr('slicer.page.noMatchBackground') : tr('slicer.page.noMatchAspect')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Replace className="size-4" />} onClick={() => setPicking(true)}>
              {template && !useGrid ? tr('slicer.page.changeTemplate') : tr('slicer.page.chooseTemplate')}
            </Button>
            {template && !useGrid && (
              <Button variant="ghost" icon={<Grid3x3 className="size-4" />} onClick={() => setManual(true)}>
                {tr('slicer.manualGrid')}
              </Button>
            )}
            {useGrid && template && (
              <Button variant="ghost" onClick={() => setManual(false)}>
                {tr('slicer.page.useTemplate', { code: template.code })}
              </Button>
            )}
          </div>
          {source && (
            <Field label={tr('slicer.page.client')} hint={tr('slicer.page.clientHint')}>
              <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder={tr('slicer.page.clientPlaceholder')} />
            </Field>
          )}
        </section>

        {/* 2 · upload */}
        <section className="card p-5 grid gap-4 content-start">
          <div className="flex items-center gap-3">
            <span className={STEP}>2</span>
            <h2 className="font-display text-xl font-semibold">{tr('slicer.page.step2')}</h2>
            {engineKind && (
              <span className="ml-auto inline-flex items-center gap-1 text-xs text-ink-soft" title={tr('slicer.page.engineTitle')}>
                <Cpu className="size-3.5" /> {engineKind === 'worker' ? tr('slicer.page.engineWorker') : tr('slicer.page.engineMain')}
              </span>
            )}
          </div>
          {!source ? (
            <ImageDropzone
              accept="image/png,image/*"
              onFiles={(f) => f[0] && onUpload(f[0])}
              label={tr('slicer.page.dropLabel')}
              hint={tr('slicer.page.dropHint')}
            >
              {loading ? (
                <span className="flex items-center gap-2 text-sm font-semibold text-deep-purple">
                  <Loader2 className="size-5 animate-spin" /> {tr('slicer.page.analysing')}
                </span>
              ) : undefined}
            </ImageDropzone>
          ) : (
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <ImageUp className="size-4 text-deep-purple" />
                <span className="font-semibold truncate max-w-[16rem]">{source.file.name}</span>
                <span className="text-ink-soft tabular-nums">
                  {source.width}×{source.height}px
                </span>
                {transparency !== null &&
                  !allNative &&
                  (transparency > 0.01 ? <Tag tone="mint">{tr('slicer.page.realAlpha')}</Tag> : <Tag tone="peach">{tr('slicer.page.flatPng')}</Tag>)}
                <ImageDropzone compact accept="image/png,image/*" onFiles={(f) => f[0] && onUpload(f[0])}>
                  <span className="text-xs font-semibold text-deep-purple px-2">{loading ? tr('common.loading') : tr('slicer.page.replaceImage')}</span>
                </ImageDropzone>
              </div>
              {transparency !== null && transparency <= 0.01 && !allNative && (
                <div className="flex gap-2 rounded-2xl bg-peach/60 p-3 text-sm text-peach-ink">
                  <AlertTriangle className="size-5 shrink-0" />
                  <p>
                    <b>{tr('slicer.page.flattenedTitle')}</b> {tr('slicer.page.flattenedBody')}
                  </p>
                </div>
              )}
              {aspectWarning && (
                <div className="flex gap-2 rounded-2xl bg-butter/60 p-3 text-sm text-butter-ink">
                  <AlertTriangle className="size-5 shrink-0" />
                  <p>{aspectWarning}</p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {source && sourceUrl && (
        <>
          {/* 3 · board + settings */}
          <section className="card p-5 mt-4 grid gap-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className={STEP}>3</span>
              <h2 className="font-display text-xl font-semibold">{tr('slicer.page.step3')}</h2>
              <span className="text-sm text-ink-soft">{tp('slicer.cells', cells.length)} · {tr('slicer.page.tapCell')}</span>
            </div>
            {useGrid && grid && <GridControls value={grid} onChange={setGrid} />}
            <div className="rounded-2xl overflow-hidden border border-line bg-canvas">
              <RectEditor
                imageUrl={sourceUrl}
                imgW={source.width}
                imgH={source.height}
                className="max-h-[70vh]"
                rects={cells.flatMap((c) => [
                  {
                    id: String(c.index),
                    rect: c.rect,
                    color: c.include ? '#7564A8' : '#9A93AE',
                    label: c.code,
                    dashed: !c.include,
                    muted: !c.include,
                  },
                  // detected drawing bbox
                  ...(c.result?.bbox ? [{ id: `${c.index}:bbox`, rect: c.result.bbox, color: '#E0567F', muted: !c.include }] : []),
                ])}
                onSelect={(id) => setAdjusting(Number(id.split(':')[0]))}
              />
            </div>
            {allNative ? (
              <p className="text-sm text-ink-soft">{tr('slicer.native.hint')}</p>
            ) : (
              <details className="group">
                <summary className="cursor-pointer text-sm font-semibold text-deep-purple min-h-11 flex items-center">{tr('slicer.page.detectionSettings')}</summary>
                <div className="pt-3">
                  <SettingsCard value={settings} onChange={setSettings} />
                </div>
              </details>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" icon={progress ? <Loader2 className="size-5 animate-spin" /> : <Sparkles className="size-5" />} onClick={runAll} disabled={!!progress || !cells.length}>
                {processed ? tr('slicer.page.rerunAll') : tr('slicer.page.run')}
              </Button>
              {progress && (
                <div className="flex-1 min-w-48">
                  <div className="h-2.5 rounded-full bg-lavender-light overflow-hidden">
                    <div className="h-full bg-deep-purple transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                  </div>
                  <p className="text-xs text-ink-soft mt-1 tabular-nums">
                    {tr('slicer.page.progress', { done: progress.done, total: progress.total })}
                  </p>
                </div>
              )}
              {stale && !progress && (
                <span className="inline-flex items-center gap-1.5 text-sm text-butter-ink">
                  <RefreshCw className="size-4" /> {tr('slicer.page.stale')}
                </span>
              )}
            </div>
          </section>

          {/* 4 · preview */}
          {processed && (
            <section className="mt-4 grid gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className={STEP}>4</span>
                <h2 className="font-display text-xl font-semibold">{tr('slicer.page.step4')}</h2>
                <span className="text-sm text-ink-soft">
                  {tr('slicer.page.summary', { ready: ready.length, empty: cells.filter((c) => c.result?.empty).length, excluded: cells.filter((c) => !c.include).length })}
                </span>
              </div>
              <CropGrid
                cells={cells}
                masterSize={settings.masterSize}
                editableNames={useGrid}
                lines={useGrid ? linkableLines(order) : []}
                onLink={onLink}
                onToggle={(i) => updateCell(i, { include: !cells.find((c) => c.index === i)?.include })}
                onAdjust={setAdjusting}
                onRename={(i, p) => updateCell(i, p)}
              />
              {useGrid && linkableLines(order).length > 0 && ready.some((c) => !c.itemId) && (
                <p className="flex gap-2 rounded-2xl bg-peach/60 p-3 text-sm text-peach-ink">
                  <AlertTriangle className="size-5 shrink-0" aria-hidden />
                  {tr('slicer.native.linkHint')}
                </p>
              )}
              <div className="sticky bottom-24 lg:bottom-4 z-10 card p-3 flex flex-wrap items-center gap-3 shadow-lg">
                {ready.length ? <CheckCircle2 className="size-5 text-mint-ink" /> : <ScanSearch className="size-5 text-ink-soft" />}
                <p className="text-sm flex-1 min-w-40">
                  <b>{ready.length}</b> {nativeReady === 0
                    ? tr('slicer.page.readyForExport', { size: settings.masterSize })
                    : tr(nativeReady === ready.length ? 'slicer.native.ready' : 'slicer.native.readyMixed')}
                  {order ? ` · ${order.code}` : ''}
                </p>
                <Button size="lg" icon={saving ? <Loader2 className="size-5 animate-spin" /> : <Play className="size-5" />} disabled={!ready.length || saving || anyProcessing || stale} onClick={confirm}>
                  {tr('slicer.page.confirm')}
                </Button>
              </div>
            </section>
          )}
        </>
      )}

      <RecentSets />

      <TemplatePickerModal open={picking} onClose={() => setPicking(false)} onPick={pick} currentId={useGrid ? undefined : template?.id} />

      {adjustCell && sourceUrl && source && (
        <AdjustModal
          key={adjustCell.index}
          cell={adjustCell}
          imageUrl={sourceUrl}
          imgW={source.width}
          imgH={source.height}
          masterSize={settings.masterSize}
          native={nativeOf(adjustCell)}
          onChange={(p) => onAdjustChange(adjustCell.index, p)}
          onRerun={() => runCells([adjustCell], false)}
          onClose={() => setAdjusting(null)}
          onPrev={adjustPos > 0 ? () => setAdjusting(cells[adjustPos - 1].index) : undefined}
          onNext={adjustPos < cells.length - 1 ? () => setAdjusting(cells[adjustPos + 1].index) : undefined}
        />
      )}
    </div>
  )
}

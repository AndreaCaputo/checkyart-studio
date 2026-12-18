import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, CheckCircle2, Cpu, Grid3x3, ImageUp, Loader2, Play, RefreshCw, Replace, ScanSearch, Sparkles } from 'lucide-react'
import { db } from '@/db/db'
import { saveFile } from '@/db/files'
import { sliceSetsRepo } from '@/db/repos'
import type { Template } from '@/db/types'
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
  resolveAssetType,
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

const STEP = 'grid place-items-center size-8 rounded-full bg-deep-purple text-white text-sm font-bold shrink-0'

export function SlicerPage() {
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
  const order = useLiveQuery(() => (orderId ? db.orders.get(orderId) : undefined), [orderId])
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
      if (origin !== 'param' && origin !== 'order' && origin !== 'picker') await autoDetect(engine, width, height)
    } catch (e) {
      toast(`Impossibile leggere l'immagine: ${e instanceof Error ? e.message : e}`, 'error')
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

  useEffect(() => {
    if (!source) return
    if (!useGrid && template) {
      setCells(cellsFromTemplate(template, source.width, source.height, order))
    } else {
      const g = grid ?? defaultGrid(source.width, source.height)
      if (!grid) setGrid(g)
      setCells((prev) => cellsFromGrid(gridRects(source.width, source.height, g), prev))
    }
    setLastRun(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, template?.id, useGrid, grid, order?.id])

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
  const stale = lastRun !== null && lastRun !== settingsKey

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
      const jobs: CellJob[] = targets.map((c) => ({ index: c.index, rect: c.rect, crop: c.crop, zoom: c.zoom, offsetX: c.offsetX, offsetY: c.offsetY }))
      const apply = (r: CellResult) => {
        if (tokens.current.get(r.index) !== mine.get(r.index)) return // superseded by a newer run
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
        toast(`Errore durante lo slicing: ${msg}`, 'error')
      } finally {
        if (batch) setProgress(null)
      }
    },
    [settings, settingsKey, template, toast],
  )

  const runAll = () => runCells(cellsRef.current, true)

  /* ---------- per-cell editing ---------- */
  const [adjusting, setAdjusting] = useState<number | null>(null)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const updateCell = (index: number, patch: CellPatch | { code?: string; name?: string }, rerun = false) => {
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

  /* ---------- confirm ---------- */
  const [clientName, setClientName] = useState('')
  const autoClient = template?.clientName || client?.displayName || client?.username || ''
  useEffect(() => setClientName(autoClient), [autoClient])
  const [saving, setSaving] = useState(false)
  const ready = exportableCells(cells)
  const processed = cells.some((c) => c.result)
  const anyProcessing = cells.some((c) => c.status === 'processing')

  const confirm = async () => {
    if (!source || !ready.length) return
    setSaving(true)
    try {
      const assetType = resolveAssetType(template, order)
      const items = []
      for (const c of ready) {
        const fileId = await saveFile(c.result!.blob!, 'slice', sliceFileName(c.code, c.name))
        items.push(sliceItem(c, fileId, assetType))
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
      toast(`${items.length} slice salvate`, 'success')
      navigate(`/toolbox/export?set=${set.id}`)
    } catch (e) {
      toast(`Salvataggio non riuscito: ${e instanceof Error ? e.message : e}`, 'error')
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
    const e = Math.abs(source.width / source.height / (template.settings.canvasWidth / template.settings.canvasHeight) - 1)
    return e > 0.005 ? `Le proporzioni dell'immagine differiscono del ${(e * 100).toFixed(1)}% dal template: controlla le celle.` : null
  }, [source, template, useGrid])

  const adjustCell = adjusting !== null ? cells.find((c) => c.index === adjusting) : undefined
  const adjustPos = adjustCell ? cells.indexOf(adjustCell) : -1

  /* ---------- render ---------- */
  return (
    <div>
      <PageHeader
        eyebrow="Toolbox · Auto-Slicer"
        title="Smart Slicing"
        description="Carica il PNG esportato da Procreate: lo slicer riconosce il template, trova i disegni in ogni cella, li ritaglia e li centra in master quadrati trasparenti."
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
        {/* 1 · template */}
        <section className="card p-5 grid gap-4 content-start">
          <div className="flex items-center gap-3">
            <span className={STEP}>1</span>
            <h2 className="font-display text-xl font-semibold">Template</h2>
          </div>
          {template && !useGrid ? (
            <div className="flex items-center gap-3">
              <Thumb fileId={template.pngFileId} className="size-20" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-deep-purple">{template.code}</p>
                <p className="font-semibold truncate">{template.name || 'Senza nome'}</p>
                <p className="text-xs text-ink-soft truncate">
                  {template.clientName || '—'} · {template.cells.length} celle · {template.settings.canvasWidth}×{template.settings.canvasHeight}
                </p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {origin === 'auto' && <Tag tone="mint">auto-detected</Tag>}
                  {origin === 'order' && order && <Tag tone="sky">from {order.code}</Tag>}
                  {resolveAssetType(template, order) === 'badge' ? <Tag tone="butter">badge</Tag> : <Tag>emote</Tag>}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl bg-butter/50 p-3">
              <Grid3x3 className="size-5 text-butter-ink shrink-0 mt-0.5" />
              <p className="text-sm text-butter-ink">
                <b>Manual grid.</b> {templates?.length ? 'Scegli un template salvato o regola la griglia a mano dopo il caricamento.' : 'Nessun template salvato: regolerai righe, colonne e margini a mano.'}
              </p>
            </div>
          )}
          {autoMatch && origin === 'auto' && template && (
            <p className="text-xs text-ink-soft">
              Riconosciuto per proporzioni (scala {Math.round(autoMatch.scale * 100)}%)
              {autoMatch.verdict === 'match' ? ' e colore di sfondo nei margini.' : ' — margini trasparenti, sfondo non verificabile.'} Puoi cambiarlo.
            </p>
          )}
          {autoMatch && !autoMatch.templateId && (
            <p className="text-xs text-ink-soft">
              {autoMatch.candidates ? 'Proporzioni compatibili ma sfondo diverso: ' : 'Nessun template con le stesse proporzioni: '}uso la griglia manuale.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Replace className="size-4" />} onClick={() => setPicking(true)}>
              {template && !useGrid ? 'Change template' : 'Choose template'}
            </Button>
            {template && !useGrid && (
              <Button variant="ghost" icon={<Grid3x3 className="size-4" />} onClick={() => setManual(true)}>
                Manual grid
              </Button>
            )}
            {useGrid && template && (
              <Button variant="ghost" onClick={() => setManual(false)}>
                Use {template.code}
              </Button>
            )}
          </div>
          {source && (
            <Field label="Client" hint="Usato per nominare il set di slice.">
              <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Nome cliente" />
            </Field>
          )}
        </section>

        {/* 2 · upload */}
        <section className="card p-5 grid gap-4 content-start">
          <div className="flex items-center gap-3">
            <span className={STEP}>2</span>
            <h2 className="font-display text-xl font-semibold">Upload Procreate PNG</h2>
            {engineKind && (
              <span className="ml-auto inline-flex items-center gap-1 text-xs text-ink-soft" title="Motore di elaborazione">
                <Cpu className="size-3.5" /> {engineKind === 'worker' ? 'Web Worker' : 'main thread'}
              </span>
            )}
          </div>
          {!source ? (
            <ImageDropzone
              accept="image/png,image/*"
              onFiles={(f) => f[0] && onUpload(f[0])}
              label="Trascina qui il PNG esportato da Procreate"
              hint="Consigliato: nascondi il livello del template prima di esportare (PNG con trasparenza)."
            >
              {loading ? (
                <span className="flex items-center gap-2 text-sm font-semibold text-deep-purple">
                  <Loader2 className="size-5 animate-spin" /> Analisi in corso…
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
                  (transparency > 0.01 ? <Tag tone="mint">trasparenza reale</Tag> : <Tag tone="peach">PNG appiattito</Tag>)}
                <ImageDropzone compact accept="image/png,image/*" onFiles={(f) => f[0] && onUpload(f[0])}>
                  <span className="text-xs font-semibold text-deep-purple px-2">{loading ? 'Caricamento…' : 'Replace image'}</span>
                </ImageDropzone>
              </div>
              {transparency !== null && transparency <= 0.01 && (
                <div className="flex gap-2 rounded-2xl bg-peach/60 p-3 text-sm text-peach-ink">
                  <AlertTriangle className="size-5 shrink-0" />
                  <p>
                    <b>Modalità flattened.</b> Il bianco/sfondo collegato al bordo della cella viene rimosso con flood fill; i bianchi racchiusi
                    nei contorni restano. Se nella cella era stampata la posa base YCH, finirà nel ritaglio. Per risultati perfetti nascondi
                    il livello del template in Procreate ed esporta di nuovo.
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
              <h2 className="font-display text-xl font-semibold">Cells & detection</h2>
              <span className="text-sm text-ink-soft">{cells.length} celle · tocca una cella per regolarla</span>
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
            <details className="group">
              <summary className="cursor-pointer text-sm font-semibold text-deep-purple min-h-11 flex items-center">Detection settings</summary>
              <div className="pt-3">
                <SettingsCard value={settings} onChange={setSettings} />
              </div>
            </details>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" icon={progress ? <Loader2 className="size-5 animate-spin" /> : <Sparkles className="size-5" />} onClick={runAll} disabled={!!progress || !cells.length}>
                {processed ? 'Re-run all' : 'Run Smart Slicing'}
              </Button>
              {progress && (
                <div className="flex-1 min-w-48">
                  <div className="h-2.5 rounded-full bg-lavender-light overflow-hidden">
                    <div className="h-full bg-deep-purple transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                  </div>
                  <p className="text-xs text-ink-soft mt-1 tabular-nums">
                    {progress.done}/{progress.total} celle
                  </p>
                </div>
              )}
              {stale && !progress && (
                <span className="inline-flex items-center gap-1.5 text-sm text-butter-ink">
                  <RefreshCw className="size-4" /> Impostazioni cambiate: rielabora per applicarle.
                </span>
              )}
            </div>
          </section>

          {/* 4 · preview */}
          {processed && (
            <section className="mt-4 grid gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className={STEP}>4</span>
                <h2 className="font-display text-xl font-semibold">Preview crops</h2>
                <span className="text-sm text-ink-soft">
                  {ready.length} pronte · {cells.filter((c) => c.result?.empty).length} vuote · {cells.filter((c) => !c.include).length} escluse
                </span>
              </div>
              <CropGrid
                cells={cells}
                masterSize={settings.masterSize}
                editableNames={useGrid}
                onToggle={(i) => updateCell(i, { include: !cells.find((c) => c.index === i)?.include })}
                onAdjust={setAdjusting}
                onRename={(i, p) => updateCell(i, p)}
              />
              <div className="sticky bottom-24 lg:bottom-4 z-10 card p-3 flex flex-wrap items-center gap-3 shadow-lg">
                {ready.length ? <CheckCircle2 className="size-5 text-mint-ink" /> : <ScanSearch className="size-5 text-ink-soft" />}
                <p className="text-sm flex-1 min-w-40">
                  <b>{ready.length}</b> master PNG {settings.masterSize}×{settings.masterSize} pronti per l'export
                  {order ? ` · ${order.code}` : ''}
                </p>
                <Button size="lg" icon={saving ? <Loader2 className="size-5 animate-spin" /> : <Play className="size-5" />} disabled={!ready.length || saving || anyProcessing || stale} onClick={confirm}>
                  Confirm slices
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

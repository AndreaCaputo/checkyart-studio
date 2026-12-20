import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Download, Lightbulb, Scissors, Sparkles, Wand2, Eye, BookmarkPlus, Save } from 'lucide-react'
import { db } from '@/db/db'
import { templatesRepo, presetsRepo } from '@/db/repos'
import { saveFile } from '@/db/files'
import { PLATFORMS, PLATFORM_LABEL, type Platform, type Preset, type Template, type UUID } from '@/db/types'
import { downloadBlob } from '@/lib/download'
import { getExportSpecs, formatsLabel } from '@/modules/export/platformSpecs'
import { Button } from '@/ui/Button'
import { Field, Input, Select } from '@/ui/Field'
import { PageHeader } from '@/ui/PageHeader'
import { Tag, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import {
  DEFAULT_SETTINGS,
  effectiveSettings,
  layoutTemplate,
  maxCellSizeForCap,
  normalizeSettings,
  validateGrid,
  type CellInput,
  type GeneratorSettings,
} from './layout'
import { assetCountLabel, assetKind, assetKinds, assetTypeForItems, defaultCell, fileSafe, resizeCells } from './labels'
import { renderTemplatePng, type RenderData } from './render'
import { SettingsForm, NumberInput } from './SettingsForm'
import { TemplatePreview } from './TemplatePreview'
import { PresetEditor, useTemplatePresets } from './TemplatePresetsManager'
import { RecentTemplates } from './RecentTemplates'

export const TIP =
  'In Procreate importa il template come livello, disegna sui livelli sopra e nascondi il livello template prima di esportare il PNG: così l’Auto-Slicer ottiene trasparenza perfetta.'

export function TipBox() {
  return (
    <div className="flex gap-3 rounded-2xl bg-butter/70 p-4 text-sm text-butter-ink">
      <Lightbulb className="size-5 shrink-0" />
      <p>{TIP}</p>
    </div>
  )
}

export function PlatformPicker({ value, onChange }: { value: Platform[]; onChange: (v: Platform[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Piattaforme">
      {PLATFORMS.map((p) => {
        const on = value.includes(p)
        return (
          <button
            key={p}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== p) : PLATFORMS.filter((x) => x === p || value.includes(x)))}
            className={`h-11 rounded-full border px-4 text-sm font-semibold transition-colors ${
              on ? 'border-deep-purple bg-deep-purple text-on-accent' : 'border-line bg-surface text-ink-soft hover:border-soft-purple'
            }`}
          >
            {PLATFORM_LABEL[p]}
          </button>
        )
      })}
    </div>
  )
}

type Source = { kind: 'order'; orderId: UUID } | { kind: 'duplicate'; templateId: UUID } | { kind: 'manual' }

export function Generator({ source }: { source: Source }) {
  const toast = useToast()
  const navigate = useNavigate()
  const presets = useTemplatePresets()
  const specs = useLiveQuery(() => getExportSpecs(), [])

  const [settings, setSettings] = useState<GeneratorSettings>(DEFAULT_SETTINGS)
  const [cells, setCells] = useState<CellInput[]>(() => resizeCells([], 4))
  const [clientName, setClientName] = useState('')
  const [platforms, setPlatforms] = useState<Platform[]>(['twitch'])
  const [orderId, setOrderId] = useState<UUID | undefined>()
  const [ready, setReady] = useState(source.kind === 'manual')
  const [missing, setMissing] = useState(false)
  const [presetId, setPresetId] = useState('')
  const [presetModal, setPresetModal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [exported, setExported] = useState<Template | null>(null)

  const sourceKey = source.kind === 'order' ? `o:${source.orderId}` : source.kind === 'duplicate' ? `d:${source.templateId}` : 'm'

  // ---- initial load from order / template ----
  useEffect(() => {
    let alive = true
    setExported(null)
    ;(async () => {
      if (source.kind === 'manual') {
        setReady(true)
        return
      }
      setReady(false)
      if (source.kind === 'order') {
        const order = await db.orders.get(source.orderId)
        if (!alive) return
        if (!order) return setMissing(true)
        const client = await db.clients.get(order.clientId)
        const catIds = order.items.map((i) => i.catalogItemId).filter((x): x is string => !!x)
        const catalog = await db.catalogItems.bulkGet(catIds)
        const byId = new Map(catalog.filter((c) => !!c).map((c) => [c!.id, c!]))
        if (!alive) return
        setOrderId(order.id)
        setClientName(client?.name || '')
        setPlatforms(order.platforms.length ? order.platforms : ['twitch'])
        setSettings((s) => ({ ...s, assetType: assetTypeForItems(order.items) }))
        setCells(
          order.items.map((it) => {
            const cat = it.catalogItemId ? byId.get(it.catalogItemId) : undefined
            const ych = it.kind === 'ych'
            return {
              itemId: it.id,
              code: it.code,
              name: it.tier ? `${it.name}${it.name ? ' · ' : ''}${it.tier}` : it.name,
              ...(ych && cat?.imageFileId ? { baseImageFileId: cat.imageFileId } : {}),
            }
          }),
        )
      } else {
        const t = await db.templates.get(source.templateId)
        if (!alive) return
        if (!t) return setMissing(true)
        setOrderId(t.orderId)
        setClientName(t.clientName)
        setPlatforms(t.platforms)
        setSettings(normalizeSettings(t.settings))
        setCells(t.cells.map(({ itemId, code, name, baseImageFileId }) => ({ itemId, code, name, baseImageFileId })))
      }
      setReady(true)
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey])

  const order = useLiveQuery(() => (orderId ? db.orders.get(orderId) : undefined), [orderId])
  const fromOrder = source.kind === 'order'
  const n = cells.length
  const layout = useMemo(() => layoutTemplate(settings, cells), [settings, cells])
  const kind = assetKind(settings.assetType)
  const assetLabel = assetCountLabel(n, settings.assetType)
  const formatLines = useMemo(() => (specs ? assetKinds(settings.assetType).flatMap((k) => formatsLabel(specs, platforms, k)) : []), [specs, platforms, settings.assetType])

  const renderData: RenderData | null = useMemo(
    () =>
      layout.cells.length
        ? {
            canvasWidth: layout.canvasWidth,
            canvasHeight: layout.canvasHeight,
            settings: effectiveSettings(settings, layout),
            cells: layout.cells,
            header: layout.header,
            footer: layout.footer,
            clientName,
            platforms,
            assetLabel,
            formatLines,
            code: 'TPL-····',
          }
        : null,
    [layout, settings, clientName, platforms, assetLabel, formatLines],
  )

  const gridError = settings.gridMode === 'manual' ? (validateGrid(n, settings.rows, settings.columns) ?? undefined) : undefined
  const capFix = !layout.fits && layout.cells.length && settings.fitMode === 'content' ? maxCellSizeForCap(settings, cells) : null
  const canExport = ready && !busy && layout.errors.length === 0 && layout.cells.length === n && n > 0

  const applyPreset = (p: Preset | undefined) => {
    setPresetId(p?.id ?? '')
    if (!p) return
    const data = normalizeSettings(p.data as GeneratorSettings)
    const next = fromOrder ? { ...data, assetType: settings.assetType } : data
    if (next.gridMode === 'manual' && validateGrid(n, next.rows, next.columns)) {
      next.gridMode = 'auto'
      toast(`La griglia ${data.columns}×${data.rows} del preset non è adatta a ${n} asset: uso la griglia automatica.`, 'error')
    } else toast(`Preset “${p.name}” applicato.`)
    setSettings(next)
  }

  const updatePreset = async () => {
    const p = presets?.find((x) => x.id === presetId)
    if (!p) return
    await presetsRepo.update(p.id, { data: settings })
    toast(`Preset “${p.name}” aggiornato.`)
  }

  const exportPng = async () => {
    if (!canExport) return
    setBusy(true)
    let createdId: string | undefined
    try {
      const name = clientName.trim() || 'Client'
      const rec = await templatesRepo.create({
        name: `${name} — ${assetLabel}`,
        orderId,
        clientName: name,
        platforms,
        settings: effectiveSettings(settings, layout),
        cells: layout.cells,
      })
      createdId = rec.id
      const blob = await renderTemplatePng({ ...renderData!, clientName: name, code: rec.code })
      const fileName = `${fileSafe(name)}_${rec.code}_template.png`
      const pngFileId = await saveFile(blob, 'template', fileName)
      await templatesRepo.update(rec.id, { pngFileId })
      downloadBlob(blob, fileName)
      setExported({ ...rec, pngFileId })
      toast(`Template ${rec.code} salvato e scaricato.`)
    } catch (e) {
      // Roll back so no template without PNG is left behind.
      if (createdId) await templatesRepo.remove(createdId).catch(() => {})
      toast(`Export non riuscito: ${(e as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  if (missing)
    return (
      <div className="card p-8 text-center">
        <p className="font-semibold">{source.kind === 'order' ? 'Commissione non trovata.' : 'Template non trovato.'}</p>
        <Button className="mt-4" variant="secondary" onClick={() => navigate('/toolbox/template')}>
          Nuovo template manuale
        </Button>
      </div>
    )

  const title = source.kind === 'duplicate' ? 'Duplicate Template' : 'Template Generator'
  const eyebrow = fromOrder ? `Toolbox · ${order?.code ?? 'Commission'}` : source.kind === 'duplicate' ? 'Toolbox · Copia' : 'Toolbox · Manual'

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description="Genera la tavola PNG da importare in Procreate: celle bianche uniformi, etichette sopra le celle, geometria salvata per l’Auto-Slicer."
        actions={
          orderId && order ? (
            <Link to={`/commissions/${orderId}`} className="inline-flex h-11 items-center rounded-full bg-lavender-light px-4 text-sm font-semibold text-deep-purple hover:bg-lavender">
              ← {order.code}
            </Link>
          ) : undefined
        }
      />

      <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        {/* ---------------- left: inputs ---------------- */}
        <aside className="grid content-start gap-6">
          <section className="card grid gap-4 p-5">
            <h2 className="text-lg font-semibold">Client & assets</h2>
            <Field label="Client name">
              <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Es. pixelmochi" />
            </Field>
            <div className="grid gap-1.5 text-sm">
              <span className="font-semibold">Platforms</span>
              <PlatformPicker value={platforms} onChange={setPlatforms} />
              {platforms.length === 0 && <span className="text-xs text-ink-soft">Nessuna piattaforma: l’header non mostrerà icone né formati.</span>}
            </div>
            {fromOrder ? (
              <p className="text-xs text-ink-soft">
                {n} asset dalla commissione. Per cambiarli modifica la commissione: il template li rilegge.
              </p>
            ) : (
              <Field label="Number of assets">
                <NumberInput value={n} min={1} max={60} suffix="" onChange={(v) => setCells((c) => resizeCells(c, v, kind))} />
              </Field>
            )}
          </section>

          <section className="card grid gap-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Preset</h2>
              <Tag tone="plain">{presets?.length ?? 0}</Tag>
            </div>
            <Select value={presetId} onChange={(e) => applyPreset(presets?.find((p) => p.id === e.target.value))}>
              <option value="">— Impostazioni attuali —</option>
              {presets?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={<BookmarkPlus className="size-4" />} onClick={() => setPresetModal(true)}>
                Save as preset
              </Button>
              {presetId && (
                <Button variant="ghost" size="sm" icon={<Save className="size-4" />} onClick={updatePreset}>
                  Update preset
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSettings((s) => ({ ...DEFAULT_SETTINGS, assetType: fromOrder ? s.assetType : DEFAULT_SETTINGS.assetType }))
                  setPresetId('')
                }}
              >
                Reset
              </Button>
            </div>
          </section>

          <section className="card p-5">
            <SettingsForm value={settings} onChange={setSettings} lockAssetType={fromOrder} gridError={gridError} />
          </section>
        </aside>

        {/* ---------------- right: preview + cells ---------------- */}
        <div className="grid content-start gap-6 min-w-0">
          <section className="card grid gap-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Preview</h2>
                <p className="text-xs text-ink-soft tabular-nums">
                  {layout.cells.length
                    ? `${layout.canvasWidth} × ${layout.canvasHeight} px · ${((layout.canvasWidth * layout.canvasHeight) / 1e6).toFixed(1)} MP · ${layout.columns}×${layout.rows} (${layout.rowLengths.join(' / ')}) · celle ${layout.cellSize} px`
                    : '—'}
                </p>
              </div>
              <Button size="lg" icon={<Download className="size-5" />} disabled={!canExport} onClick={exportPng}>
                {busy ? 'Genero il PNG…' : 'Export PNG'}
              </Button>
            </div>

            {layout.errors.length > 0 && (
              <div className="flex flex-wrap items-start gap-3 rounded-2xl bg-rose/60 p-4 text-sm text-rose-ink">
                <AlertTriangle className="size-5 shrink-0" />
                <div className="flex-1 grid gap-1">
                  {layout.errors.map((e) => (
                    <p key={e}>{e}</p>
                  ))}
                </div>
                {capFix && (
                  <Button variant="secondary" size="sm" icon={<Wand2 className="size-4" />} onClick={() => setSettings((s) => ({ ...s, cellSize: capFix }))}>
                    Adatta al limite iPad ({capFix} px)
                  </Button>
                )}
              </div>
            )}

            <TemplatePreview data={ready ? renderData : null} />
            <TipBox />
          </section>

          {exported && (
            <section className="card flex flex-wrap items-center gap-4 border-mint p-5">
              <Thumb fileId={exported.pngFileId} className="size-20" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-semibold">
                  <Sparkles className="size-4 text-mint-ink" /> {exported.code} pronto
                </p>
                <p className="text-sm text-ink-soft">Disegna in Procreate, poi carica il PNG nell’Auto-Slicer: userà queste coordinate esatte.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={<Eye className="size-4" />} onClick={() => navigate(`/toolbox/template?template=${exported.id}`)}>
                  View
                </Button>
                <Button icon={<Scissors className="size-4" />} onClick={() => navigate(`/toolbox/slicer?template=${exported.id}`)}>
                  Open Auto-Slicer
                </Button>
              </div>
            </section>
          )}

          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Cells</h2>
              <span className="text-xs text-ink-soft">{assetLabel}</span>
            </div>
            <ol className="grid gap-2 sm:grid-cols-2">
              {cells.map((c, i) => (
                <li key={i} className="flex items-center gap-2 rounded-2xl bg-canvas p-2">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-lavender text-xs font-bold text-deep-purple tabular-nums">{i + 1}</span>
                  {c.baseImageFileId && <Thumb fileId={c.baseImageFileId} className="size-11" />}
                  {fromOrder ? (
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-deep-purple">{c.code}</p>
                      <p className="truncate text-sm">{c.name || '—'}</p>
                    </div>
                  ) : (
                    <>
                      <Input
                        aria-label={`Codice cella ${i + 1}`}
                        value={c.code}
                        onChange={(e) => setCells((cs) => cs.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))}
                        className="w-24 shrink-0 font-semibold"
                      />
                      <Input
                        aria-label={`Nome cella ${i + 1}`}
                        value={c.name}
                        onChange={(e) => setCells((cs) => cs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      />
                    </>
                  )}
                </li>
              ))}
            </ol>
            {!fromOrder && (
              <Button
                className="mt-3"
                variant="ghost"
                size="sm"
                onClick={() => setCells((cs) => cs.map((x, i) => ({ ...x, ...defaultCell(i, kind) })))}
              >
                Ripristina codici e nomi predefiniti
              </Button>
            )}
          </section>

          <RecentTemplates />
        </div>
      </div>

      <PresetEditor
        open={presetModal}
        initial={settings}
        onClose={(saved) => {
          setPresetModal(false)
          if (saved) setPresetId(saved.id)
        }}
      />
    </>
  )
}

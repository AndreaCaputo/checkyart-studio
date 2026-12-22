import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Download, Lightbulb, Scissors, Sparkles, Wand2, Eye, BookmarkPlus, Save } from 'lucide-react'
import { db } from '@/db/db'
import { useT } from '@/i18n'
import { templatesRepo, presetsRepo } from '@/db/repos'
import { saveFile } from '@/db/files'
import { PLATFORMS, PLATFORM_LABEL, type Platform, type Preset, type Template, type UUID } from '@/db/types'
import { downloadBlob } from '@/lib/download'
import { itemChoicesText } from '@/lib/serviceOptions'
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

export function TipBox() {
  const { t } = useT()
  return (
    <div className="flex gap-3 rounded-2xl bg-butter/70 p-4 text-sm text-butter-ink">
      <Lightbulb className="size-5 shrink-0" />
      <p>{t('templates.tip')}</p>
    </div>
  )
}

export function PlatformPicker({ value, onChange }: { value: Platform[]; onChange: (v: Platform[]) => void }) {
  const { t } = useT()
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t('templates.platformsAria')}>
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
  const { t, tp } = useT()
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
            const note = itemChoicesText(it)
            return {
              itemId: it.id,
              code: it.code,
              name: it.tier ? `${it.name}${it.name ? ' · ' : ''}${it.tier}` : it.name,
              ...(ych && cat?.imageFileId ? { baseImageFileId: cat.imageFileId } : {}),
              ...(note ? { note } : {}),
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
        setCells(t.cells.map(({ itemId, code, name, baseImageFileId, note }) => ({ itemId, code, name, baseImageFileId, note })))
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
      toast(t('templates.gen.gridMismatch', { columns: data.columns, rows: data.rows, n }), 'error')
    } else toast(t('templates.gen.presetApplied', { name: p.name }))
    setSettings(next)
  }

  const updatePreset = async () => {
    const p = presets?.find((x) => x.id === presetId)
    if (!p) return
    await presetsRepo.update(p.id, { data: settings })
    toast(t('templates.gen.presetUpdated', { name: p.name }))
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
      toast(t('templates.gen.exported', { code: rec.code }))
    } catch (e) {
      // Roll back so no template without PNG is left behind.
      if (createdId) await templatesRepo.remove(createdId).catch(() => {})
      toast(t('templates.gen.exportFailed', { message: (e as Error).message }), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (missing)
    return (
      <div className="card p-8 text-center">
        <p className="font-semibold">{source.kind === 'order' ? t('templates.gen.orderNotFound') : t('templates.view.notFound')}</p>
        <Button className="mt-4" variant="secondary" onClick={() => navigate('/toolbox/template')}>
          {t('templates.gen.newManual')}
        </Button>
      </div>
    )

  const title = source.kind === 'duplicate' ? t('templates.gen.titleDuplicate') : t('templates.gen.title')
  const eyebrow = fromOrder
    ? t('templates.gen.eyebrowOrder', { code: order?.code ?? t('templates.gen.commission') })
    : source.kind === 'duplicate'
      ? t('templates.gen.eyebrowCopy')
      : t('templates.gen.eyebrowManual')

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={t('templates.gen.description')}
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
            <h2 className="text-lg font-semibold">{t('templates.gen.clientAssets')}</h2>
            <Field label={t('templates.gen.clientName')}>
              <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder={t('templates.gen.clientPlaceholder')} />
            </Field>
            <div className="grid gap-1.5 text-sm">
              <span className="font-semibold">{t('templates.platforms')}</span>
              <PlatformPicker value={platforms} onChange={setPlatforms} />
              {platforms.length === 0 && <span className="text-xs text-ink-soft">{t('templates.gen.noPlatform')}</span>}
            </div>
            {fromOrder ? (
              <p className="text-xs text-ink-soft">
                {tp('templates.gen.fromOrder', n)}
              </p>
            ) : (
              <Field label={t('templates.gen.numberOfAssets')}>
                <NumberInput value={n} min={1} max={60} suffix="" onChange={(v) => setCells((c) => resizeCells(c, v, kind))} />
              </Field>
            )}
          </section>

          <section className="card grid gap-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{t('templates.gen.preset')}</h2>
              <Tag tone="plain">{presets?.length ?? 0}</Tag>
            </div>
            <Select value={presetId} onChange={(e) => applyPreset(presets?.find((p) => p.id === e.target.value))}>
              <option value="">{t('templates.gen.presetCurrent')}</option>
              {presets?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={<BookmarkPlus className="size-4" />} onClick={() => setPresetModal(true)}>
                {t('templates.gen.saveAsPreset')}
              </Button>
              {presetId && (
                <Button variant="ghost" size="sm" icon={<Save className="size-4" />} onClick={updatePreset}>
                  {t('templates.gen.updatePreset')}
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
                {t('templates.gen.reset')}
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
                <h2 className="text-lg font-semibold">{t('templates.gen.preview')}</h2>
                <p className="text-xs text-ink-soft tabular-nums">
                  {layout.cells.length
                    ? t('templates.gen.previewInfo', {
                        w: layout.canvasWidth,
                        h: layout.canvasHeight,
                        mp: ((layout.canvasWidth * layout.canvasHeight) / 1e6).toFixed(1),
                        columns: layout.columns,
                        rows: layout.rows,
                        rowLengths: layout.rowLengths.join(' / '),
                        size: layout.cellSize,
                      })
                    : '—'}
                </p>
              </div>
              <Button size="lg" icon={<Download className="size-5" />} disabled={!canExport} onClick={exportPng}>
                {busy ? t('templates.gen.generating') : t('templates.gen.exportPng')}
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
                    {t('templates.gen.fitIpad', { size: capFix })}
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
                  <Sparkles className="size-4 text-mint-ink" /> {t('templates.gen.ready', { code: exported.code })}
                </p>
                <p className="text-sm text-ink-soft">{t('templates.gen.readyHint')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={<Eye className="size-4" />} onClick={() => navigate(`/toolbox/template?template=${exported.id}`)}>
                  {t('templates.gen.view')}
                </Button>
                <Button icon={<Scissors className="size-4" />} onClick={() => navigate(`/toolbox/slicer?template=${exported.id}`)}>
                  {t('templates.openSlicer')}
                </Button>
              </div>
            </section>
          )}

          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t('templates.cells')}</h2>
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
                      {c.note && <p className="text-xs text-ink-soft break-words">{c.note}</p>}
                    </div>
                  ) : (
                    <div className="grid min-w-0 flex-1 gap-1.5">
                      <div className="flex items-center gap-2">
                        <Input
                          aria-label={t('templates.gen.cellCodeAria', { n: i + 1 })}
                          value={c.code}
                          onChange={(e) => setCells((cs) => cs.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))}
                          className="w-24 shrink-0 font-semibold"
                        />
                        <Input
                          aria-label={t('templates.gen.cellNameAria', { n: i + 1 })}
                          value={c.name}
                          onChange={(e) => setCells((cs) => cs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                        />
                      </div>
                      <Input
                        aria-label={t('templates.gen.cellNoteAria', { n: i + 1 })}
                        placeholder={t('templates.gen.cellNotePlaceholder')}
                        value={c.note ?? ''}
                        onChange={(e) => setCells((cs) => cs.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                      />
                    </div>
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
                {t('templates.gen.resetCells')}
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

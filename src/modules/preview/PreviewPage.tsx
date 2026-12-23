import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, ImagePlus, Trash2 } from 'lucide-react'
import { useT, type TKey } from '@/i18n'
import { db } from '@/db/db'
import { saveFile } from '@/db/files'
import { ordersRepo } from '@/db/repos'
import { uuid } from '@/db/records'
import { isNativeType, type SliceSet } from '@/db/types'
import { Button } from '@/ui/Button'
import { PageHeader } from '@/ui/PageHeader'
import { Checkbox, Field, Input, Select } from '@/ui/Field'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { EmptyState, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { canvasFits, canvasToBlob, createCanvas, loadBitmap } from '@/lib/image'
import { downloadBlob, formatDate } from '@/lib/download'
import { MAX_OUTPUT, clampOutputSize, moveItem, safeFileName, type LayoutMode } from './layout'
import { BACKGROUNDS, SIZE_PRESETS, customBackground } from './presets'
import { renderPreview, type Bitmap, type PreviewOptions } from './render'

interface AssetRow {
  key: string
  name: string
  blob: Blob
  included: boolean
  upload?: boolean
  /** Illustration / Twitch asset: never used as the emote of the chat mock. */
  native?: boolean
}

/** Finished illustrations larger than any preview are reduced once decoded, to spare iPad memory. */
async function loadNative(blob: Blob): Promise<Bitmap> {
  const bmp = await loadBitmap(blob)
  const k = MAX_OUTPUT / Math.max(bmp.width, bmp.height)
  if (k >= 1 || 'naturalWidth' in bmp) return bmp
  try {
    const small = await createImageBitmap(bmp, {
      resizeWidth: Math.max(1, Math.round(bmp.width * k)),
      resizeHeight: Math.max(1, Math.round(bmp.height * k)),
      resizeQuality: 'high',
    })
    bmp.close()
    return small
  } catch {
    return bmp
  }
}

const LAYOUTS: { id: LayoutMode; labelKey: TKey }[] = [
  { id: 'grid', labelKey: 'preview.layout.grid' },
  { id: 'row', labelKey: 'preview.layout.row' },
  { id: 'showcase', labelKey: 'preview.layout.showcase' },
]

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="card p-5 grid gap-4">
      <h2 className="text-lg font-semibold flex items-center gap-2.5">
        <span className="grid place-items-center size-7 rounded-full bg-lavender text-deep-purple text-xs font-bold">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  )
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5 rounded-2xl bg-lavender-light p-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`flex-1 min-h-11 px-3 rounded-xl text-sm font-semibold transition-colors ${
            value === o.id ? 'bg-surface text-deep-purple shadow-sm' : 'text-ink-soft hover:text-deep-purple'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function PreviewPage() {
  const { t, tp } = useT()
  const toast = useToast()
  const [params] = useSearchParams()
  const setParam = params.get('set') ?? undefined
  const orderParam = params.get('order') ?? undefined

  const [setId, setSetId] = useState<string | undefined>(setParam)
  const [orderId, setOrderId] = useState<string | undefined>(orderParam)
  const [assets, setAssets] = useState<AssetRow[]>([])
  const [clientName, setClientName] = useState('')
  const [title, setTitle] = useState('')
  const [layout, setLayout] = useState<LayoutMode>('grid')
  const [showLabels, setShowLabels] = useState(true)
  const [chatMock, setChatMock] = useState(false)
  const [chatKey, setChatKey] = useState<string>()
  const [bgId, setBgId] = useState('lavender')
  const [customColor, setCustomColor] = useState('#CFE8FF')
  const [pattern, setPattern] = useState(true)
  const [watermark, setWatermark] = useState(false)
  const [sizeId, setSizeId] = useState('landscape')
  const [customW, setCustomW] = useState('1600')
  const [customH, setCustomH] = useState('900')
  const [busy, setBusy] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const bitmaps = useRef(new Map<string, Bitmap>())
  const [bitmapVer, setBitmapVer] = useState(0)

  // Sources
  useEffect(() => setSetId(setParam), [setParam])
  useEffect(() => setOrderId(orderParam), [orderParam])

  const orderSets = useLiveQuery(
    async () => (orderParam ? (await db.sliceSets.where('orderId').equals(orderParam).toArray()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : []),
    [orderParam],
    [] as SliceSet[],
  )
  const recentSets = useLiveQuery(() => db.sliceSets.orderBy('createdAt').reverse().limit(12).toArray(), [], [] as SliceSet[])
  const order = useLiveQuery(() => (orderId ? db.orders.get(orderId) : undefined), [orderId])
  const recentPreviews = useLiveQuery(() => db.files.where('kind').equals('preview').reverse().sortBy('createdAt').then((l) => l.slice(0, 12)), [], [])

  const pickableSets = orderParam ? orderSets : recentSets

  useEffect(() => {
    if (orderParam && !setId && orderSets.length) setSetId(orderSets[0]?.id)
  }, [orderParam, setId, orderSets])

  useEffect(() => {
    if (!setId) return
    let cancelled = false
    ;(async () => {
      const set = await db.sliceSets.get(setId)
      if (!set || cancelled) return
      const files = await db.files.bulkGet(set.items.map((i) => i.fileId))
      if (cancelled) return
      const rows: AssetRow[] = []
      set.items.forEach((it, idx) => {
        const f = files[idx]
        if (f) rows.push({ key: `${set.id}:${it.cellIndex}:${it.fileId}`, name: it.name || it.code, blob: f.blob, included: true, native: isNativeType(it.assetType) })
      })
      setAssets((prev) => [...rows, ...prev.filter((r) => r.upload)])
      setClientName(set.clientName)
      if (set.orderId) setOrderId(set.orderId)
    })()
    return () => {
      cancelled = true
    }
  }, [setId])

  const addUploads = (files: File[]) => {
    setAssets((prev) => [
      ...prev,
      ...files.map((f) => ({ key: `up-${uuid()}`, name: f.name.replace(/\.[^.]+$/, ''), blob: f, included: true, upload: true })),
    ])
  }

  // Decode bitmaps
  useEffect(() => {
    let cancelled = false
    for (const a of assets) {
      if (bitmaps.current.has(a.key)) continue
      ;(a.native ? loadNative(a.blob) : loadBitmap(a.blob))
        .then((b) => {
          if (cancelled) return
          bitmaps.current.set(a.key, b)
          setBitmapVer((v) => v + 1)
        })
        .catch(() => toast(t('preview.toast.unreadable', { name: a.name }), 'error'))
    }
    return () => {
      cancelled = true
    }
  }, [assets, toast, t])

  const included = useMemo(() => assets.filter((a) => a.included), [assets])
  const chatAssets = useMemo(() => included.filter((a) => !a.native), [included])
  const effectiveChatKey = (chatAssets.find((a) => a.key === chatKey) ?? chatAssets[0])?.key

  const out = useMemo(() => {
    const preset = SIZE_PRESETS.find((s) => s.id === sizeId)
    if (preset) return { w: preset.w, h: preset.h }
    return { w: clampOutputSize(Number(customW)), h: clampOutputSize(Number(customH)) }
  }, [sizeId, customW, customH])

  const background = useMemo(() => BACKGROUNDS.find((b) => b.id === bgId) ?? customBackground(customColor), [bgId, customColor])

  const buildOptions = useCallback(
    (): PreviewOptions => ({
      width: out.w,
      height: out.h,
      layout,
      showLabels,
      chatMock: chatMock && !!effectiveChatKey,
      clientName,
      title,
      background,
      pattern,
      watermark,
    }),
    [out, layout, showLabels, chatMock, effectiveChatKey, clientName, title, background, pattern, watermark],
  )

  const previewAssets = useCallback(
    () => included.map((a) => ({ key: a.key, name: a.name, bitmap: bitmaps.current.get(a.key) })),
    [included],
  )

  // Live preview (scaled on screen)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    const timer = setTimeout(() => {
      if (cancelled) return
      const ratio = Math.min(1, 1100 / out.w)
      renderPreview(canvas, buildOptions(), previewAssets(), effectiveChatKey, ratio).catch(() => {})
    }, 80)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [buildOptions, previewAssets, effectiveChatKey, bitmapVer, out.w])

  const exportPng = async () => {
    if (!included.length) return toast(t('preview.toast.noAssets'), 'error')
    if (!canvasFits(out.w, out.h)) return toast(t('preview.toast.tooBig'), 'error')
    setBusy(true)
    try {
      const canvas = createCanvas(1, 1)
      await renderPreview(canvas, buildOptions(), previewAssets(), effectiveChatKey, 1)
      const blob = await canvasToBlob(canvas)
      const name = `${safeFileName(clientName)}_preview.png`
      downloadBlob(blob, name)
      const fileId = await saveFile(blob, 'preview', name)
      if (orderId && order) await ordersRepo.addGeneratedFiles(orderId, [fileId])
      toast(orderId && order ? t('preview.toast.exportedOrder') : t('preview.toast.exported'), 'success')
    } catch (e) {
      toast(e instanceof Error ? e.message : t('preview.toast.exportFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const iconBtn = 'grid place-items-center size-11 rounded-xl text-ink-soft hover:bg-lavender-light hover:text-deep-purple disabled:opacity-30 disabled:pointer-events-none'

  return (
    <div>
      <PageHeader
        eyebrow={t('preview.eyebrow')}
        title={t('preview.title')}
        description={t('preview.description')}
        actions={
          <Button size="lg" icon={<Download className="size-4" />} onClick={exportPng} disabled={busy || !included.length}>
            {busy ? t('preview.exporting') : t('preview.export')}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] items-start">
        {/* Preview column */}
        <div className="grid gap-6 lg:sticky lg:top-4">
          <div className="card p-3 sm:p-4">
            <div className="rounded-xl overflow-hidden bg-[repeating-conic-gradient(#f1eefb_0%_25%,#fff_0%_50%)] bg-[length:20px_20px]">
              <canvas ref={canvasRef} className="block w-full h-auto" style={{ aspectRatio: `${out.w} / ${out.h}` }} />
            </div>
            <p className="mt-2 text-xs text-ink-soft">
              {tp('preview.output', included.length, { w: out.w, h: out.h })}
              {order ? t('preview.outputOrder', { code: order.code }) : ''}
            </p>
          </div>

          <div className="card p-5">
            <h2 className="text-lg font-semibold mb-3">{t('preview.recent.title')}</h2>
            {recentPreviews.length === 0 ? (
              <p className="text-sm text-ink-soft">{t('preview.recent.empty')}</p>
            ) : (
              <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {recentPreviews.map((f) => (
                  <li key={f.id} className="grid gap-1.5">
                    <Thumb fileId={f.id} className="w-full aspect-video" />
                    <p className="text-xs font-semibold truncate" title={f.name}>
                      {f.name}
                    </p>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs text-ink-soft">{formatDate(f.createdAt)}</span>
                      <button
                        type="button"
                        aria-label={t('preview.recent.download', { name: f.name })}
                        className="grid place-items-center size-9 rounded-lg text-deep-purple hover:bg-lavender-light"
                        onClick={() => downloadBlob(f.blob, f.name)}
                      >
                        <Download className="size-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Controls column */}
        <div className="grid gap-5">
          <Section n={1} title={t('preview.section.source')}>
            {pickableSets.length > 0 ? (
              <Field label={orderParam ? t('preview.source.orderSets') : t('preview.source.recentSets')}>
                <Select value={setId ?? ''} onChange={(e) => setSetId(e.target.value || undefined)}>
                  <option value="">{t('preview.source.none')}</option>
                  {pickableSets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {tp('preview.source.option', s.items.length, { name: s.clientName || t('preview.source.unnamed'), date: formatDate(s.createdAt) })}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <p className="text-sm text-ink-soft">
                {orderParam ? t('preview.source.emptyOrder') : t('preview.source.empty')}
              </p>
            )}
            <ImageDropzone
              multiple
              compact
              accept="image/png,image/webp"
              onFiles={addUploads}
              label={t('preview.source.upload')}
              hint={t('preview.source.uploadHint')}
            />
          </Section>

          <Section n={2} title={t('preview.section.assets')}>
            {assets.length === 0 ? (
              <EmptyState icon={ImagePlus} title={t('preview.assets.emptyTitle')} description={t('preview.assets.emptyDescription')} />
            ) : (
              <ul className="grid gap-2">
                {assets.map((a, i) => (
                  <li key={a.key} className={`flex items-center gap-2 rounded-2xl border p-2 ${a.included ? 'border-line bg-surface' : 'border-line bg-canvas opacity-60'}`}>
                    <AssetThumb blob={a.blob} />
                    <span className="flex-1 min-w-0 text-sm font-semibold truncate" title={a.name}>
                      {a.name}
                    </span>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={a.included ? t('preview.assets.exclude', { name: a.name }) : t('preview.assets.include', { name: a.name })}
                      onClick={() => setAssets((p) => p.map((x) => (x.key === a.key ? { ...x, included: !x.included } : x)))}
                    >
                      {a.included ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                    </button>
                    <button type="button" className={iconBtn} aria-label={t('preview.assets.up')} disabled={i === 0} onClick={() => setAssets((p) => moveItem(p, i, i - 1))}>
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={t('preview.assets.down')}
                      disabled={i === assets.length - 1}
                      onClick={() => setAssets((p) => moveItem(p, i, i + 1))}
                    >
                      <ArrowDown className="size-4" />
                    </button>
                    {a.upload && (
                      <button
                        type="button"
                        className={iconBtn}
                        aria-label={t('preview.assets.remove', { name: a.name })}
                        onClick={() => {
                          bitmaps.current.delete(a.key)
                          setAssets((p) => p.filter((x) => x.key !== a.key))
                        }}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section n={3} title={t('preview.section.layout')}>
            <Segmented value={layout} options={LAYOUTS.map((l) => ({ id: l.id, label: t(l.labelKey) }))} onChange={setLayout} />
            <Checkbox label={t('preview.layout.labels')} description={t('preview.layout.labelsHint')} checked={showLabels} onChange={setShowLabels} />
            <Checkbox label={t('preview.layout.chat')} description={t('preview.layout.chatHint')} checked={chatMock} onChange={setChatMock} />
            {chatMock && chatAssets.length > 1 && (
              <Field label={t('preview.layout.chatEmote')}>
                <Select value={effectiveChatKey ?? ''} onChange={(e) => setChatKey(e.target.value)}>
                  {chatAssets.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </Section>

          <Section n={4} title={t('preview.section.branding')}>
            <Field label={t('preview.branding.client')} hint={t('preview.branding.clientHint')}>
              <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder={t('preview.branding.clientPlaceholder')} />
            </Field>
            <Field label={t('preview.branding.title')}>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('preview.branding.titlePlaceholder')} />
            </Field>
            <Checkbox label={t('preview.branding.watermark')} description={t('preview.branding.watermarkHint')} checked={watermark} onChange={setWatermark} />
          </Section>

          <Section n={5} title={t('preview.section.background')}>
            <div className="flex flex-wrap items-center gap-3">
              {BACKGROUNDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={b.label}
                  title={b.label}
                  aria-pressed={bgId === b.id}
                  onClick={() => setBgId(b.id)}
                  className={`size-11 rounded-full border border-ink/10 transition-shadow ${bgId === b.id ? 'ring-2 ring-deep-purple ring-offset-2' : ''}`}
                  style={{ background: `linear-gradient(135deg, ${b.colors[0]}, ${b.colors[1]})` }}
                />
              ))}
              <label
                title={t('preview.bg.customColor')}
                className={`relative size-11 rounded-full border border-ink/10 overflow-hidden cursor-pointer ${bgId === 'custom' ? 'ring-2 ring-deep-purple ring-offset-2' : ''}`}
                style={{ background: bgId === 'custom' ? customColor : 'conic-gradient(#ffb3c7,#ffe3a3,#b9f0d2,#a9d6ff,#cdb8ff,#ffb3c7)' }}
              >
                <input
                  type="color"
                  value={customColor}
                  aria-label={t('preview.bg.customColor')}
                  onChange={(e) => {
                    setCustomColor(e.target.value)
                    setBgId('custom')
                  }}
                  className="absolute inset-0 opacity-0 cursor-pointer size-full"
                />
              </label>
            </div>
            <Checkbox label={t('preview.bg.pattern')} description={t('preview.bg.patternHint')} checked={pattern} onChange={setPattern} />
          </Section>

          <Section n={6} title={t('preview.section.output')}>
            <Segmented
              value={sizeId}
              options={[...SIZE_PRESETS.map((s) => ({ id: s.id, label: s.label })), { id: 'custom', label: t('preview.size.custom') }]}
              onChange={setSizeId}
            />
            {sizeId === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('preview.size.width')} hint={t('preview.size.widthHint')}>
                  <Input type="number" inputMode="numeric" min={256} max={4096} value={customW} onChange={(e) => setCustomW(e.target.value)} />
                </Field>
                <Field label={t('preview.size.height')}>
                  <Input type="number" inputMode="numeric" min={256} max={4096} value={customH} onChange={(e) => setCustomH(e.target.value)} />
                </Field>
              </div>
            )}
          </Section>
        </div>
      </div>
    </div>
  )
}

function AssetThumb({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return (
    <span className="block size-12 shrink-0 rounded-xl overflow-hidden bg-lavender-light">
      {url && <img src={url} alt="" className="size-full object-contain" draggable={false} />}
    </span>
  )
}

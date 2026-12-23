import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Copy, Crosshair, ImageIcon, Library, Pipette, Plus, Save, Trash2 } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { newPaletteColor, palettesRepo } from '@/db/repos'
import type { PaletteColor, UUID } from '@/db/types'
import { Button } from '@/ui/Button'
import { inputClass } from '@/ui/Field'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { Modal } from '@/ui/Modal'
import { Swatch, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { useBlobUrl, useFileUrl } from '@/ui/useFileUrl'
import { formatDate } from '@/lib/download'
import { clientPalettes } from '@/modules/clients/clientLogic'
import { normalizeHex, rgbToHex, uid } from './logic'

interface EyeDropperCtor {
  new (): { open: () => Promise<{ sRGBHex: string }> }
}
const eyeDropper = (globalThis as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper

/**
 * Character palette: quick add (native picker + HEX + preview + optional name),
 * screen eyedropper where supported (Chromium desktop), and a canvas picker on any
 * reference image as the fallback that works on iPad.
 */
export function PaletteEditor({
  palette,
  onChange,
  clientId,
  orderId,
  referenceFileIds,
}: {
  palette: PaletteColor[]
  onChange: (p: PaletteColor[] | ((p: PaletteColor[]) => PaletteColor[])) => void
  clientId: UUID
  orderId?: UUID
  referenceFileIds: UUID[]
}) {
  const { t, tp, locale } = useT()
  const toast = useToast()
  const [hex, setHex] = useState('#B9A8EA')
  const [hexText, setHexText] = useState('#B9A8EA')
  const [name, setName] = useState('')
  const [picker, setPicker] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const client = useLiveQuery(() => (clientId ? db.clients.get(clientId) : undefined), [clientId])

  // The palette this client used last, offered while this commission has none.
  const previous = useLiveQuery(async () => {
    if (!clientId) return undefined
    const orders = (await db.orders.where('clientId').equals(clientId).toArray()).filter((o) => o.id !== orderId)
    return clientPalettes(orders, await db.palettes.where('clientId').equals(clientId).toArray()).get(clientId)
  }, [clientId, orderId])

  const setCandidate = (h: string) => {
    setHex(h)
    setHexText(h)
  }
  const add = () => {
    const h = normalizeHex(hexText)
    if (!h) return toast(t('commissions.palette.invalidHex'), 'error')
    onChange((p) => [...p, newPaletteColor(h, name.trim())])
    setName('')
  }
  const patch = (id: string, p: Partial<PaletteColor>) => onChange((list) => list.map((c) => (c.id === id ? { ...c, ...p } : c)))

  async function sampleScreen() {
    if (!eyeDropper) return
    try {
      const r = await new eyeDropper().open()
      setCandidate(r.sRGBHex.toUpperCase().slice(0, 7))
    } catch {
      /* cancelled */
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="font-semibold">{t('commissions.palette.title')}</h3>
        <Button size="sm" variant="ghost" icon={<Library className="size-4" />} onClick={() => setImportOpen(true)}>
          {t('commissions.palette.import')}
        </Button>
      </div>

      {/* Quick add */}
      <div className="rounded-2xl bg-canvas p-3 grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative size-12 rounded-xl overflow-hidden border border-ink/10 cursor-pointer shrink-0" style={{ background: normalizeHex(hexText) ?? hex }} title={t('commissions.palette.colorPicker')}>
            <input type="color" aria-label={t('commissions.palette.colorPicker')} value={hex} onChange={(e) => setCandidate(e.target.value.toUpperCase())} className="absolute inset-0 opacity-0 cursor-pointer" />
          </label>
          <input
            aria-label={t('commissions.palette.hex')}
            value={hexText}
            onChange={(e) => {
              setHexText(e.target.value)
              const n = normalizeHex(e.target.value)
              if (n) setHex(n)
            }}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            className={`${inputClass} h-11 w-28 font-mono uppercase ${normalizeHex(hexText) ? '' : 'border-rose'}`}
          />
          <input aria-label={t('commissions.palette.colorName')} placeholder={t('commissions.palette.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} className={`${inputClass} h-11 flex-1 min-w-32`} />
          <Button icon={<Plus className="size-4" />} onClick={add}>
            {t('common.add')}
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {eyeDropper && (
            <Button size="sm" variant="ghost" icon={<Pipette className="size-4" />} onClick={sampleScreen}>
              {t('commissions.palette.eyedropper')}
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={<Crosshair className="size-4" />} onClick={() => setPicker(true)}>
            {t('commissions.palette.fromImage')}
          </Button>
        </div>
      </div>

      {palette.length === 0 && previous ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-lavender bg-lavender-light p-3">
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-sm font-semibold">{t('commissions.palette.previous', { name: client?.name ?? '' })}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {previous.map((c) => (
                <li key={c.id} className="flex" title={c.name ? `${c.name} · ${c.hex}` : c.hex}>
                  <Swatch hex={c.hex} size="size-7" />
                </li>
              ))}
            </ul>
          </div>
          <Button
            onClick={() => {
              onChange(previous.map((c) => ({ ...c, id: uid() })))
              toast(tp('commissions.palette.imported', previous.length))
            }}
          >
            {t('commissions.palette.usePrevious')}
          </Button>
        </div>
      ) : palette.length === 0 ? (
        <p className="text-sm text-ink-soft mt-3">{t('commissions.palette.none')}</p>
      ) : (
        <ul className="grid gap-2 mt-3">
          {palette.map((c) => (
            <PaletteRow key={c.id} color={c} onChange={(p) => patch(c.id, p)} onRemove={() => onChange((l) => l.filter((x) => x.id !== c.id))} />
          ))}
        </ul>
      )}

      {palette.length > 0 && clientId && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-2"
          icon={<Save className="size-4" />}
          onClick={async () => {
            await palettesRepo.create({
              name: `${client?.name ?? t('commissions.paletteLabel')} · ${new Date().toLocaleDateString(locale)}`,
              clientId,
              colors: palette.map((c) => ({ ...c, id: uid() })),
            })
            toast(t('commissions.palette.saved'))
          }}
        >
          {t('commissions.palette.saveToClient')}
        </Button>
      )}

      <ImagePickerModal open={picker} referenceFileIds={referenceFileIds} onClose={() => setPicker(false)} onPick={(h) => setCandidate(h)} />
      <ImportModal
        open={importOpen}
        clientId={clientId}
        excludeOrderId={orderId}
        onClose={() => setImportOpen(false)}
        onImport={(colors, replace) => {
          onChange((p) => (replace ? colors : [...p, ...colors]))
          setImportOpen(false)
          toast(tp('commissions.palette.imported', colors.length))
        }}
      />
    </div>
  )
}

function PaletteRow({ color, onChange, onRemove }: { color: PaletteColor; onChange: (p: Partial<PaletteColor>) => void; onRemove: () => void }) {
  const { t } = useT()
  const [hexText, setHexText] = useState(color.hex)
  useEffect(() => setHexText(color.hex), [color.hex])
  return (
    <li className="grid grid-cols-[auto_6.5rem_1fr_auto] gap-2 items-center bg-surface border border-line rounded-2xl p-1.5">
      <label className="relative size-10 rounded-xl overflow-hidden border border-ink/10 cursor-pointer" style={{ background: color.hex }}>
        <input type="color" aria-label={t('commissions.palette.editColor')} value={color.hex} onChange={(e) => onChange({ hex: e.target.value.toUpperCase() })} className="absolute inset-0 opacity-0 cursor-pointer" />
      </label>
      <input
        aria-label={t('commissions.palette.hex')}
        value={hexText}
        onChange={(e) => {
          setHexText(e.target.value)
          const n = normalizeHex(e.target.value)
          if (n) onChange({ hex: n })
        }}
        onBlur={() => setHexText(color.hex)}
        className={`${inputClass} h-10 font-mono uppercase`}
      />
      <input aria-label={t('commissions.palette.colorName')} placeholder={t('commissions.palette.rowNamePlaceholder')} value={color.name} onChange={(e) => onChange({ name: e.target.value })} className={`${inputClass} h-10`} />
      <button type="button" aria-label={t('commissions.palette.removeColor')} onClick={onRemove} className="grid place-items-center size-10 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink">
        <Trash2 className="size-4" />
      </button>
    </li>
  )
}

/** Canvas colour picker on a reference image or a temporary upload (works with touch). */
function ImagePickerModal({ open, referenceFileIds, onClose, onPick }: { open: boolean; referenceFileIds: UUID[]; onClose: () => void; onPick: (hex: string) => void }) {
  const { t } = useT()
  const [fileId, setFileId] = useState<UUID | undefined>()
  const [temp, setTemp] = useState<File | undefined>()
  const [hover, setHover] = useState<string | undefined>()
  const stored = useFileUrl(temp ? undefined : fileId)
  const tempUrl = useBlobUrl(temp)
  const url = tempUrl ?? stored
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (open && !fileId && referenceFileIds.length) setFileId(referenceFileIds[0])
  }, [open, fileId, referenceFileIds])

  useEffect(() => {
    if (!url || !canvas.current) return
    const img = new Image()
    img.onload = () => {
      const c = canvas.current
      if (!c) return
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
      c.width = Math.round(img.width * scale)
      c.height = Math.round(img.height * scale)
      c.getContext('2d', { willReadFrequently: true })?.drawImage(img, 0, 0, c.width, c.height)
    }
    img.src = url
  }, [url])

  const sample = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current
    if (!c) return
    const r = c.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * c.width)
    const y = Math.floor(((e.clientY - r.top) / r.height) * c.height)
    const d = c.getContext('2d', { willReadFrequently: true })?.getImageData(x, y, 1, 1).data
    return d && d[3] > 0 ? rgbToHex(d[0], d[1], d[2]) : undefined
  }

  return (
    <Modal open={open} onClose={onClose} title={t('commissions.palette.pickerTitle')} size="xl">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {referenceFileIds.map((id) => (
            <button key={id} type="button" onClick={() => { setTemp(undefined); setFileId(id) }} className={`rounded-xl border-2 ${id === fileId && !temp ? 'border-deep-purple' : 'border-transparent'}`} aria-label={t('commissions.palette.useReference')}>
              <Thumb fileId={id} className="size-14" fit="cover" />
            </button>
          ))}
          <div className="w-56">
            <ImageDropzone compact onFiles={(f) => f[0] && setTemp(f[0])} label={t('commissions.palette.otherImage')} />
          </div>
        </div>
        {url ? (
          <>
            <p className="text-sm text-ink-soft flex items-center gap-2">
              {t('commissions.palette.clickPoint')}
              {hover && (<span className="inline-flex items-center gap-1.5 font-mono"><Swatch hex={hover} size="size-5" /> {hover}</span>)}
            </p>
            <canvas
              ref={canvas}
              onPointerMove={(e) => setHover(sample(e))}
              onPointerUp={(e) => {
                const h = sample(e)
                if (h) {
                  onPick(h)
                  onClose()
                }
              }}
              className="w-full h-auto max-h-[60dvh] object-contain rounded-xl border border-line cursor-crosshair touch-none bg-[conic-gradient(#eee_25%,#fff_0_50%,#eee_0_75%,#fff_0)] bg-[length:16px_16px]"
            />
          </>
        ) : (
          <p className="text-sm text-ink-soft flex items-center gap-2"><ImageIcon className="size-4" /> {t('commissions.palette.uploadHint')}</p>
        )}
      </div>
    </Modal>
  )
}

/** Import from the client's saved palettes, previous orders or the general library. */
function ImportModal({ open, clientId, excludeOrderId, onClose, onImport }: { open: boolean; clientId: UUID; excludeOrderId?: UUID; onClose: () => void; onImport: (colors: PaletteColor[], replace: boolean) => void }) {
  const { t, locale } = useT()
  const sources = useLiveQuery(async () => {
    const saved = await db.palettes.orderBy('createdAt').reverse().toArray()
    const orders = clientId ? (await db.orders.where('clientId').equals(clientId).reverse().sortBy('createdAt')).filter((o) => o.id !== excludeOrderId && o.palette.length) : []
    return [
      ...saved.filter((p) => p.clientId === clientId && clientId).map((p) => ({ id: p.id, title: p.name, sub: t('commissions.palette.srcClient'), colors: p.colors })),
      ...orders.map((o) => ({ id: o.id, title: o.code, sub: t('commissions.palette.srcOrder', { date: formatDate(o.createdAt) }), colors: o.palette })),
      ...saved.filter((p) => !clientId || p.clientId !== clientId).map((p) => ({ id: p.id, title: p.name, sub: t('commissions.palette.srcLibrary'), colors: p.colors })),
    ]
  }, [clientId, excludeOrderId, locale])
  const fresh = (cs: PaletteColor[]) => cs.map((c) => ({ ...c, id: uid() }))
  return (
    <Modal open={open} onClose={onClose} title={t('commissions.palette.importTitle')} size="lg">
      {!sources?.length ? (
        <p className="text-sm text-ink-soft">{t('commissions.palette.importEmpty')}</p>
      ) : (
        <ul className="grid gap-2">
          {sources.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3">
              <span className="flex-1 min-w-40">
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-xs text-ink-soft">{s.sub}</span>
              </span>
              <span className="flex flex-wrap gap-1">{s.colors.map((c) => <Swatch key={c.id} hex={c.hex} size="size-6" />)}</span>
              <span className="flex gap-1.5">
                <Button size="sm" variant="ghost" icon={<Copy className="size-4" />} onClick={() => onImport(fresh(s.colors), false)}>{t('common.add')}</Button>
                <Button size="sm" onClick={() => onImport(fresh(s.colors), true)}>{t('commissions.palette.replace')}</Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

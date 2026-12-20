import { useState } from 'react'
import { Crop, Loader2, Maximize2, RefreshCw, RotateCcw } from 'lucide-react'
import { Button } from '@/ui/Button'
import { Checkbox } from '@/ui/Field'
import { Modal } from '@/ui/Modal'
import { Tag } from '@/ui/misc'
import { useBlobUrl } from '@/ui/useFileUrl'
import { clampRect, expandRect, unionRect, type Rect } from './core'
import { CHECKER_BG, RectEditor } from './RectEditor'
import type { CellState } from './session'

export type CellPatch = Partial<Pick<CellState, 'rect' | 'crop' | 'zoom' | 'offsetX' | 'offsetY' | 'include'>>

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (v: number) => string
  onChange: (v: number) => void
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="flex justify-between font-semibold">
        {label}
        <span className="tabular-nums text-ink-soft font-normal">{format(value)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full h-11 accent-deep-purple" />
    </label>
  )
}

/** Manual adjustment of one cell: cell rect, crop area, centering offset, zoom, include. */
export function AdjustModal({
  cell,
  imageUrl,
  imgW,
  imgH,
  masterSize,
  onChange,
  onRerun,
  onClose,
  onPrev,
  onNext,
}: {
  cell: CellState
  imageUrl: string
  imgW: number
  imgH: number
  masterSize: number
  onChange: (patch: CellPatch) => void
  onRerun: () => void
  onClose: () => void
  onPrev?: () => void
  onNext?: () => void
}) {
  const url = useBlobUrl(cell.result?.blob)
  const crop = cell.crop ?? cell.result?.bbox ?? undefined
  // The view stays fixed while dragging (a moving viewport would make drags jump); "Fit view" refits it.
  const fit = (): Rect => {
    const focus = crop ? unionRect(cell.rect, crop) : cell.rect
    const pad = Math.max(focus.w, focus.h) * 0.3
    return clampRect(expandRect(focus, pad), imgW, imgH) ?? { x: 0, y: 0, w: imgW, h: imgH }
  }
  const [view, setView] = useState<Rect>(fit)
  const half = masterSize / 2

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={`Adjust · ${cell.code} ${cell.name}`}
      footer={
        <div className="flex flex-wrap justify-between gap-2 w-full">
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onPrev} disabled={!onPrev}>
              ← Prev
            </Button>
            <Button variant="ghost" onClick={onNext} disabled={!onNext}>
              Next →
            </Button>
          </div>
          <Button onClick={onClose}>Done</Button>
        </div>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
        <div className="grid gap-2 content-start">
          <div className="rounded-2xl overflow-hidden border border-line">
            <RectEditor
              imageUrl={imageUrl}
              imgW={imgW}
              imgH={imgH}
              view={view}
              className="max-h-[60vh]"
              rects={[
                { id: 'cell', rect: cell.rect, color: '#7564A8', label: 'Cell', editable: true, dashed: true },
                ...(crop ? [{ id: 'crop', rect: crop, color: '#E0567F', label: 'Crop', editable: true }] : []),
              ]}
              onChange={(id, r) => onChange(id === 'cell' ? { rect: r } : { crop: r })}
            />
          </div>
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" icon={<Maximize2 className="size-4" />} onClick={() => setView(fit())}>
              Fit view
            </Button>
          </div>
          <p className="text-xs text-ink-soft">
            Trascina i rettangoli (dito, Pencil o mouse). <b className="text-deep-purple">Cell</b> = area analizzata,{' '}
            <b className="text-rose-ink">Crop</b> = ritaglio finale. Dopo ogni modifica la cella viene rielaborata.
          </p>
        </div>

        <div className="grid gap-4 content-start">
          <div className="relative aspect-square rounded-2xl overflow-hidden border border-line" style={{ background: CHECKER_BG }}>
            {url && <img src={url} alt="" className="size-full object-contain" />}
            {cell.status === 'processing' && (
              <span className="absolute inset-0 grid place-items-center bg-surface/50">
                <Loader2 className="size-6 animate-spin text-deep-purple" />
              </span>
            )}
            {cell.status !== 'processing' && cell.result?.empty && (
              <span className="absolute inset-0 grid place-items-center text-sm text-ink-soft">Nessun disegno trovato</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {cell.result && <Tag tone={cell.result.mode === 'alpha' ? 'mint' : 'peach'}>{cell.result.mode}</Tag>}
            <Tag tone="plain">{masterSize}px</Tag>
            {cell.crop ? <Tag tone="sky">crop manuale</Tag> : <Tag tone="lavender">crop auto</Tag>}
          </div>

          <Slider label="Zoom" value={cell.zoom} min={0.3} max={1.5} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(zoom) => onChange({ zoom })} />
          <Slider label="Offset X" value={cell.offsetX} min={-half} max={half} step={1} format={(v) => `${v}px`} onChange={(offsetX) => onChange({ offsetX })} />
          <Slider label="Offset Y" value={cell.offsetY} min={-half} max={half} step={1} format={(v) => `${v}px`} onChange={(offsetY) => onChange({ offsetY })} />

          <Checkbox label="Include in export" checked={cell.include} onChange={(include) => onChange({ include })} />

          <div className="grid grid-cols-2 gap-2">
            {!crop && (
              <Button variant="secondary" icon={<Crop className="size-4" />} onClick={() => onChange({ crop: { ...cell.rect } })} className="col-span-2">
                Manual crop
              </Button>
            )}
            {cell.crop && (
              <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={() => onChange({ crop: undefined })}>
                Auto crop
              </Button>
            )}
            <Button
              variant="secondary"
              icon={<RotateCcw className="size-4" />}
              onClick={() => onChange({ zoom: 1, offsetX: 0, offsetY: 0 })}
              disabled={cell.zoom === 1 && cell.offsetX === 0 && cell.offsetY === 0}
            >
              Re-center
            </Button>
            <Button icon={<RefreshCw className="size-4" />} onClick={onRerun} className="col-span-2">
              Re-run cell
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

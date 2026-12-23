import { useState } from 'react'
import { useT } from '@/i18n'
import { Crop, Loader2, Maximize2, RefreshCw, RotateCcw } from 'lucide-react'
import { Button } from '@/ui/Button'
import { Checkbox } from '@/ui/Field'
import { Modal } from '@/ui/Modal'
import { Tag } from '@/ui/misc'
import { useBlobUrl } from '@/ui/useFileUrl'
import { clampRect, expandRect, unionRect, type Rect } from './core'
import { CHECKER_BG, RectEditor } from './RectEditor'
import { ResultTags } from './parts'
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
  native,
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
  /** Crop only: zoom, centering and master size do not apply. */
  native: boolean
  onChange: (patch: CellPatch) => void
  onRerun: () => void
  onClose: () => void
  onPrev?: () => void
  onNext?: () => void
}) {
  const { t } = useT()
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
      title={t('slicer.adjust.title', { code: cell.code, name: cell.name })}
      footer={
        <div className="flex flex-wrap justify-between gap-2 w-full">
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onPrev} disabled={!onPrev}>
              {t('slicer.adjust.prev')}
            </Button>
            <Button variant="ghost" onClick={onNext} disabled={!onNext}>
              {t('slicer.adjust.next')}
            </Button>
          </div>
          <Button onClick={onClose}>{t('slicer.adjust.done')}</Button>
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
                { id: 'cell', rect: cell.rect, color: '#7564A8', label: t('slicer.adjust.cell'), editable: true, dashed: true },
                ...(crop ? [{ id: 'crop', rect: crop, color: '#E0567F', label: t('slicer.adjust.crop'), editable: true }] : []),
              ]}
              onChange={(id, r) => onChange(id === 'cell' ? { rect: r } : { crop: r })}
            />
          </div>
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" icon={<Maximize2 className="size-4" />} onClick={() => setView(fit())}>
              {t('slicer.adjust.fitView')}
            </Button>
          </div>
          <p className="text-xs text-ink-soft">
            {t('slicer.adjust.helpDrag')}
            <b className="text-deep-purple">{t('slicer.adjust.cell')}</b>
            {t('slicer.adjust.helpCell')} <b className="text-rose-ink">{t('slicer.adjust.crop')}</b>
            {t('slicer.adjust.helpCrop')}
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
              <span className="absolute inset-0 grid place-items-center text-sm text-ink-soft">{t('slicer.adjust.noDrawing')}</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {cell.result && <ResultTags result={cell.result} />}
            {!native && <Tag tone="plain">{masterSize}px</Tag>}
            {cell.crop ? <Tag tone="sky">{t('slicer.adjust.cropManual')}</Tag> : <Tag tone="lavender">{t('slicer.adjust.cropAuto')}</Tag>}
          </div>

          {!native && (
            <>
              <Slider label={t('slicer.adjust.zoom')} value={cell.zoom} min={0.3} max={1.5} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(zoom) => onChange({ zoom })} />
              <Slider label={t('slicer.adjust.offsetX')} value={cell.offsetX} min={-half} max={half} step={1} format={(v) => `${v}px`} onChange={(offsetX) => onChange({ offsetX })} />
              <Slider label={t('slicer.adjust.offsetY')} value={cell.offsetY} min={-half} max={half} step={1} format={(v) => `${v}px`} onChange={(offsetY) => onChange({ offsetY })} />
            </>
          )}

          <Checkbox label={t('slicer.adjust.include')} checked={cell.include} onChange={(include) => onChange({ include })} />

          <div className="grid grid-cols-2 gap-2">
            {!crop && (
              <Button variant="secondary" icon={<Crop className="size-4" />} onClick={() => onChange({ crop: { ...cell.rect } })} className="col-span-2">
                {t('slicer.adjust.manualCrop')}
              </Button>
            )}
            {cell.crop && (
              <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={() => onChange({ crop: undefined })}>
                {t('slicer.adjust.autoCrop')}
              </Button>
            )}
            {!native && (
              <Button
                variant="secondary"
                icon={<RotateCcw className="size-4" />}
                onClick={() => onChange({ zoom: 1, offsetX: 0, offsetY: 0 })}
                disabled={cell.zoom === 1 && cell.offsetX === 0 && cell.offsetY === 0}
              >
                {t('slicer.adjust.recenter')}
              </Button>
            )}
            <Button icon={<RefreshCw className="size-4" />} onClick={onRerun} className="col-span-2">
              {t('slicer.adjust.rerun')}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

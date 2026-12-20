import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { dragRect, type Handle, type Rect } from './core'

export interface EditableRect {
  id: string
  rect: Rect
  color: string
  label?: string
  editable?: boolean
  dashed?: boolean
  muted?: boolean
}

/**
 * SVG overlay of the uploaded board with draggable/resizable rects.
 * Pointer events → works with mouse, touch and Apple Pencil. Coordinates are image px.
 */
export function RectEditor({
  imageUrl,
  imgW,
  imgH,
  view,
  rects,
  onChange,
  onSelect,
  className = '',
}: {
  imageUrl: string
  imgW: number
  imgH: number
  view?: Rect
  rects: EditableRect[]
  onChange?: (id: string, rect: Rect) => void
  onSelect?: (id: string) => void
  className?: string
}) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; handle: Handle; start: { x: number; y: number }; rect: Rect; pid: number } | null>(null)
  const v = view ?? { x: 0, y: 0, w: imgW, h: imgH }
  const bounds = { x: 0, y: 0, w: imgW, h: imgH }
  const unit = Math.max(v.w, v.h) / 100 // ~1% of the view
  const handleR = unit * 1.6

  const toImage = (e: { clientX: number; clientY: number }) => {
    const s = svg.current
    const m = s?.getScreenCTM()
    if (!s || !m) return { x: 0, y: 0 }
    const pt = s.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }

  const start = (e: ReactPointerEvent, r: EditableRect, handle: Handle) => {
    onSelect?.(r.id)
    if (!r.editable || !onChange) return
    e.preventDefault()
    e.stopPropagation()
    svg.current?.setPointerCapture(e.pointerId)
    drag.current = { id: r.id, handle, start: toImage(e), rect: r.rect, pid: e.pointerId }
  }

  const move = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d || d.pid !== e.pointerId) return
    const p = toImage(e)
    const next = dragRect(d.rect, d.handle, p.x - d.start.x, p.y - d.start.y, bounds, Math.max(4, unit))
    onChange?.(d.id, { x: Math.round(next.x), y: Math.round(next.y), w: Math.round(next.w), h: Math.round(next.h) })
  }

  const end = (e: ReactPointerEvent) => {
    if (drag.current?.pid === e.pointerId) drag.current = null
  }

  const handles: { h: Handle; fx: number; fy: number; cursor: string }[] = [
    { h: 'nw', fx: 0, fy: 0, cursor: 'nwse-resize' },
    { h: 'ne', fx: 1, fy: 0, cursor: 'nesw-resize' },
    { h: 'sw', fx: 0, fy: 1, cursor: 'nesw-resize' },
    { h: 'se', fx: 1, fy: 1, cursor: 'nwse-resize' },
    { h: 'n', fx: 0.5, fy: 0, cursor: 'ns-resize' },
    { h: 's', fx: 0.5, fy: 1, cursor: 'ns-resize' },
    { h: 'w', fx: 0, fy: 0.5, cursor: 'ew-resize' },
    { h: 'e', fx: 1, fy: 0.5, cursor: 'ew-resize' },
  ]

  return (
    <svg
      ref={svg}
      viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`}
      preserveAspectRatio="xMidYMid meet"
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className={`block w-full select-none ${className}`}
      style={{ aspectRatio: `${v.w} / ${v.h}`, background: 'repeating-conic-gradient(#ece9f6 0 25%, #fff 0 50%) 0 0 / 16px 16px' }}
    >
      <image href={imageUrl} x={0} y={0} width={imgW} height={imgH} preserveAspectRatio="none" />
      {rects.map((r) => (
        <g key={r.id} opacity={r.muted ? 0.45 : 1}>
          <rect
            x={r.rect.x}
            y={r.rect.y}
            width={r.rect.w}
            height={r.rect.h}
            fill={r.color}
            fillOpacity={r.editable ? 0.08 : 0.04}
            stroke={r.color}
            strokeWidth={2}
            strokeDasharray={r.dashed ? '6 4' : undefined}
            vectorEffect="non-scaling-stroke" // i18n-ignore: SVG attribute
            style={{ cursor: r.editable ? 'move' : onSelect ? 'pointer' : 'default', touchAction: r.editable ? 'none' : 'auto' }}
            onPointerDown={(e) => start(e, r, 'move')}
          />
          {r.label && (
            <text
              x={r.rect.x + unit * 0.6}
              y={r.rect.y + unit * 3}
              fontSize={unit * 2.6}
              fontWeight={700}
              fill={r.color}
              stroke="#fff"
              strokeWidth={unit * 0.5}
              paintOrder="stroke"
              pointerEvents="none"
            >
              {r.label}
            </text>
          )}
          {r.editable &&
            onChange &&
            handles.map((h) => (
              <g key={h.h}>
                <circle
                  cx={r.rect.x + r.rect.w * h.fx}
                  cy={r.rect.y + r.rect.h * h.fy}
                  r={handleR}
                  fill="#fff"
                  stroke={r.color}
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke" // i18n-ignore: SVG attribute
                  pointerEvents="none"
                />
                {/* larger invisible hit area for fingers / Pencil */}
                <circle
                  cx={r.rect.x + r.rect.w * h.fx}
                  cy={r.rect.y + r.rect.h * h.fy}
                  r={handleR * 2.6}
                  fill="transparent"
                  style={{ cursor: h.cursor, touchAction: 'none' }}
                  onPointerDown={(e) => start(e, r, h.h)}
                />
              </g>
            ))}
        </g>
      ))}
    </svg>
  )
}

export const CHECKER_BG = 'repeating-conic-gradient(#ece9f6 0 25%, #fff 0 50%) 0 0 / 14px 14px'

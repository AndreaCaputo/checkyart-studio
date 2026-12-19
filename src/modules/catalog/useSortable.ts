import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { arrayMove, dropIndex, shiftFor } from './order'

interface DragState {
  id: string
  from: number
  to: number
  dy: number
  size: number
}

interface Session {
  pointerId: number
  startY: number
  startTop: number
  centers: number[]
  from: number
  size: number
  lastY: number
}

const EDGE = 72 // px from the viewport edge that triggers auto-scroll
const SCROLL_STEP = 14

/**
 * Vertical drag & drop reordering with pointer events (mouse, touch, pen).
 * Only the handle starts a drag (`handleProps`, with `touch-action: none`), so rows
 * stay scrollable on iPad. Arrow keys on a focused handle move the row by one.
 * `onCommit` receives the full new id order; keep it optimistic in the caller.
 */
export function useSortable(ids: string[], onCommit: (ids: string[]) => void) {
  const [drag, setDragState] = useState<DragState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const setDrag = (d: DragState | null) => {
    dragRef.current = d
    setDragState(d)
  }
  const session = useRef<Session | null>(null)
  const rows = useRef(new Map<string, HTMLElement>())
  const container = useRef<HTMLElement | null>(null)
  const raf = useRef(0)
  const idsRef = useRef(ids)
  idsRef.current = ids

  const rowRef = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) rows.current.set(id, el)
      else rows.current.delete(id)
    },
    [],
  )

  const update = (clientY: number) => {
    const s = session.current
    if (!s || !container.current) return
    s.lastY = clientY
    const shift = s.startTop - container.current.getBoundingClientRect().top
    const dy = clientY - s.startY + shift
    const to = dropIndex(s.centers, s.from, s.centers[s.from] + dy)
    if (dragRef.current) setDrag({ ...dragRef.current, dy, to })
  }

  // Auto-scroll the window while dragging near the top/bottom edge.
  useEffect(() => {
    if (!drag) return
    const tick = () => {
      const s = session.current
      if (!s) return
      const h = window.innerHeight
      const step = s.lastY < EDGE ? -SCROLL_STEP : s.lastY > h - EDGE ? SCROLL_STEP : 0
      if (step) {
        window.scrollBy(0, step)
        update(s.lastY)
      }
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [drag !== null])

  const end = (commit: boolean) => {
    const d = dragRef.current
    session.current = null
    setDrag(null)
    if (commit && d && d.to !== d.from) onCommit(arrayMove(idsRef.current, d.from, d.to))
  }

  const handleProps = (id: string) => ({
    'data-drag-handle': true,
    style: { touchAction: 'none', cursor: drag?.id === id ? 'grabbing' : 'grab' } as CSSProperties,
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const from = idsRef.current.indexOf(id)
      if (from < 0 || !container.current) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      const rects = idsRef.current.map((x) => rows.current.get(x)?.getBoundingClientRect())
      const centers = rects.map((r) => (r ? r.top + r.height / 2 : 0))
      const own = rects[from]
      const next = centers[from + 1] ?? undefined
      const prev = centers[from - 1] ?? undefined
      const size = next !== undefined ? next - centers[from] : prev !== undefined ? centers[from] - prev : (own?.height ?? 0)
      session.current = {
        pointerId: e.pointerId,
        startY: e.clientY,
        startTop: container.current.getBoundingClientRect().top,
        centers,
        from,
        size,
        lastY: e.clientY,
      }
      setDrag({ id, from, to: from, dy: 0, size })
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (session.current?.pointerId !== e.pointerId) return
      update(e.clientY)
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      if (session.current?.pointerId === e.pointerId) end(true)
    },
    onPointerCancel: () => end(false),
    onLostPointerCapture: () => {
      if (session.current) end(true)
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const i = idsRef.current.indexOf(id)
      if (e.key === 'ArrowUp' && i > 0) {
        e.preventDefault()
        onCommit(arrayMove(idsRef.current, i, i - 1))
      } else if (e.key === 'ArrowDown' && i < idsRef.current.length - 1) {
        e.preventDefault()
        onCommit(arrayMove(idsRef.current, i, i + 1))
      }
    },
  })

  const rowStyle = (id: string): CSSProperties => {
    if (!drag) return {}
    if (id === drag.id)
      return { transform: `translateY(${drag.dy}px)`, position: 'relative', zIndex: 30, transition: 'none' }
    const index = ids.indexOf(id)
    return { transform: `translateY(${shiftFor(index, drag.from, drag.to, drag.size)}px)`, transition: 'transform 160ms ease' }
  }

  return {
    containerRef: (el: HTMLElement | null) => {
      container.current = el
    },
    rowRef,
    handleProps,
    rowStyle,
    draggingId: drag?.id,
  }
}

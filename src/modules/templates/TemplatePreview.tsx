import { useEffect, useRef, useState } from 'react'
import { useT } from '@/i18n'
import { ensureFonts, loadCellBitmaps, renderTemplate, type RenderData } from './render'

/**
 * Live preview: draws the board with the SAME renderer as the export, scaled to the
 * container width (debounced, never the full-resolution canvas).
 */
export function TemplatePreview({ data }: { data: RenderData | null }) {
  const { t: tr } = useT()
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const c = canvas.current
    if (!c || !data || !width || data.canvasWidth <= 0) return
    let cancelled = false
    const t = setTimeout(async () => {
      await ensureFonts()
      const bitmaps = await loadCellBitmaps(data.cells)
      if (cancelled) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const cssW = width
      const cssH = Math.round((cssW * data.canvasHeight) / data.canvasWidth)
      c.width = Math.round(cssW * dpr)
      c.height = Math.round(cssH * dpr)
      c.style.width = `${cssW}px`
      c.style.height = `${cssH}px`
      const ctx = c.getContext('2d')
      if (!ctx) return
      renderTemplate(ctx, data, bitmaps, c.width / data.canvasWidth)
    }, 120)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [data, width])

  return (
    <div ref={wrap} className="w-full">
      {data && data.canvasWidth > 0 ? (
        <canvas ref={canvas} className="block w-full rounded-xl shadow-[0_10px_40px_-18px_color-mix(in_srgb,var(--color-glow)_60%,transparent)]" aria-label={tr('templates.preview.aria')} />
      ) : (
        <div className="grid aspect-[4/3] place-items-center rounded-xl bg-lavender-light text-sm text-ink-soft">{tr('templates.preview.none')}</div>
      )}
    </div>
  )
}

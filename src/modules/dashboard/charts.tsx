/**
 * Hand-made charts (no library). Specs from the dataviz method:
 * bars ≤ 24px, 4px rounded data-end square at the baseline, hairline solid grid,
 * text in ink tokens (never series color), hover tooltip per mark, table view.
 * Palette (validated, light surface #fff, all-pairs): #2e9b74 · #7564a8 · #d99a1e
 * (#d99a1e < 3:1 → always shipped with visible labels/counts).
 * primary/progress follow the colour theme (CSS variables); done/waiting are semantic
 * and stay fixed in every theme.
 */
import { useState, type ReactNode } from 'react'
import { locale, t } from '@/i18n'

export const SERIES = {
  primary: 'var(--color-deep-purple)', // theme accent
  primaryMuted: 'var(--color-lavender)', // out-of-period bars (accent tint)
  done: '#2e9b74',
  progress: 'var(--color-deep-purple)',
  waiting: '#d99a1e',
} as const

function niceMax(v: number): number {
  if (v <= 0) return 1
  const exp = 10 ** Math.floor(Math.log10(v))
  const f = v / exp
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return nice * exp
}

const compact = (n: number) =>
  n >= 10_000 ? new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n) : new Intl.NumberFormat(locale()).format(n)

export interface ColumnDatum {
  key: string
  label: string
  value: number
  highlight: boolean
  tooltip: ReactNode
}

/** Single-series column chart; highlighted columns = inside the selected period. */
export function ColumnChart({ data, height = 180, ariaLabel }: { data: ColumnDatum[]; height?: number; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)))
  const ticks = [0, max / 2, max]
  const peak = data.reduce((best, d, i) => (d.value > (data[best]?.value ?? 0) ? i : best), 0)

  return (
    <div className="relative select-none" role="img" aria-label={ariaLabel}>
      <div className="flex gap-2">
        {/* y axis */}
        <div className="relative w-10 shrink-0 text-[11px] text-ink-soft tabular-nums" style={{ height }}>
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: height - (tick / max) * height }}>
              {compact(tick)}
            </span>
          ))}
        </div>
        <div className="relative flex-1 min-w-0" style={{ height }} onPointerLeave={() => setHover(null)}>
          {ticks.map((tick) => (
            <div
              key={tick}
              className={`absolute inset-x-0 h-px ${tick === 0 ? 'bg-chart-axis' : 'bg-line'}`}
              style={{ top: height - (tick / max) * height }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {data.map((d, i) => {
              const h = (d.value / max) * height
              const showLabel = hover === i || (hover === null && i === peak && d.value > 0)
              return (
                <div
                  key={d.key}
                  className="relative flex-1 flex justify-center items-end cursor-default"
                  onPointerEnter={() => setHover(i)}
                  onClick={() => setHover(i)}
                >
                  {hover === i && <div className="absolute inset-0 bg-lavender-light/50 rounded-md" />}
                  {showLabel && (
                    <span
                      className="absolute text-[11px] font-semibold text-ink tabular-nums whitespace-nowrap"
                      style={{ bottom: h + 4 }}
                    >
                      {compact(d.value)}
                    </span>
                  )}
                  <div
                    className="relative w-[60%] max-w-6 min-w-1.5 rounded-t-[4px] transition-[height]"
                    style={{ height: Math.max(d.value > 0 ? 2 : 0, h), background: d.highlight ? SERIES.primary : SERIES.primaryMuted }}
                  />
                </div>
              )
            })}
          </div>
          {hover !== null && data[hover] && (
            <div
              className="absolute z-10 -translate-x-1/2 -translate-y-full card px-3 py-2 text-xs pointer-events-none whitespace-nowrap"
              style={{
                left: `${Math.min(85, Math.max(15, ((hover + 0.5) / data.length) * 100))}%`,
                top: Math.max(0, height - (data[hover].value / max) * height - 22),
              }}
            >
              {data[hover].tooltip}
            </div>
          )}
        </div>
      </div>
      <div className="flex gap-2 mt-1.5">
        <div className="w-10 shrink-0" />
        <div className="flex flex-1 min-w-0">
          {data.map((d, i) => (
            <span
              key={d.key}
              className={`flex-1 text-center text-[11px] tabular-nums truncate ${d.highlight ? 'text-ink font-semibold' : 'text-ink-soft'} ${
                data.length > 8 && i % 2 === 1 ? 'max-sm:invisible' : ''
              }`}
            >
              {d.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export interface Segment {
  key: string
  label: string
  value: number
  color: string
}

/** Part-to-whole bar with 2px surface gaps + a legend that carries the counts. */
export function SegmentBar({ segments, ariaLabel }: { segments: Segment[]; ariaLabel: string }) {
  const [hover, setHover] = useState<string | null>(null)
  const total = segments.reduce((s, x) => s + x.value, 0)
  const visible = segments.filter((s) => s.value > 0)
  return (
    <div>
      <div className="flex h-6 gap-0.5 rounded-[4px] overflow-hidden bg-canvas" role="img" aria-label={ariaLabel}>
        {visible.map((s) => (
          <div
            key={s.key}
            className="h-full transition-opacity"
            style={{ width: `${(s.value / total) * 100}%`, background: s.color, opacity: hover && hover !== s.key ? 0.45 : 1 }}
            onPointerEnter={() => setHover(s.key)}
            onPointerLeave={() => setHover(null)}
            title={`${s.label}: ${s.value} (${Math.round((s.value / total) * 100)}%)`}
          />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-3 gap-2">
        {segments.map((s) => (
          <li
            key={s.key}
            className={`flex flex-col justify-between rounded-xl px-2.5 py-2 transition-colors ${hover === s.key ? 'bg-lavender-light' : ''}`}
            onPointerEnter={() => setHover(s.key)}
            onPointerLeave={() => setHover(null)}
          >
            <span className="flex items-start gap-1.5 text-xs leading-tight text-ink-soft">
              <span className="mt-0.5 size-2.5 rounded-full shrink-0" style={{ background: s.color }} />
              <span>{s.label}</span>
            </span>
            <span className="block mt-0.5 text-lg font-semibold tabular-nums text-ink">
              {s.value}
              {total > 0 && <span className="ml-1 text-xs font-medium text-ink-soft">{Math.round((s.value / total) * 100)}%</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Collapsible accessible table view of a chart. */
export function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer text-deep-purple font-semibold inline-flex items-center min-h-11">{t('dashboard.chart.showTable')}</summary>
      <table className="w-full mt-1 tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-ink-soft text-left">
            {head.map((h) => (
              <th key={h} className={`font-semibold py-1 pr-3 ${h === head[0] ? "" : "text-right"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r[0])} className="border-t border-line">
              {r.map((c, i) => (
                <td key={i} className={`py-1 pr-3 ${i ? 'text-right' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

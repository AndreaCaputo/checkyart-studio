import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/** Height of the top bar: the row sticks right below it. */
const TOP_BAR = 64

/**
 * One row of underlined tabs that scrolls sideways (an arrow shows where there is more) and stays under the top bar while the page
 * scrolls. No parent may have `overflow: hidden` (use `overflow-clip`), or it stops sticking.
 */
export function StickyTabs<T extends string>({
  value,
  onChange,
  tabs,
  label,
  className = '',
}: {
  value: T
  onChange: (v: T) => void
  tabs: { value: T; label: ReactNode }[]
  label: string
  className?: string
}) {
  const start = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLElement>(null)
  const last = useRef(value)
  const [more, setMore] = useState({ left: false, right: false })

  // No dependencies: labels (counts, language) change the width of the row too.
  useEffect(() => {
    const row = strip.current
    if (!row) return
    const measure = () => {
      const left = row.scrollLeft > 4
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 4
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }))
    }
    measure()
    row.addEventListener('scroll', measure, { passive: true })
    const size = new ResizeObserver(measure)
    size.observe(row)
    return () => {
      row.removeEventListener('scroll', measure)
      size.disconnect()
    }
  })

  useEffect(() => {
    const row = strip.current
    const tab = row?.querySelector<HTMLElement>('[aria-current]')
    if (row && tab) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2 })
    if (last.current === value) return
    last.current = value
    // Changed while scrolled down: show the new section from its beginning.
    const top = start.current?.getBoundingClientRect().top ?? 0
    if (top < TOP_BAR) window.scrollBy({ top: top - TOP_BAR })
  }, [value])

  return (
    <>
      <div ref={start} aria-hidden />
      <div className={`sticky top-16 z-10 border-b border-line ${className}`}>
        <nav ref={strip} aria-label={label} className="relative flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((o) => {
            const on = o.value === value
            return (
              <button
                key={o.value}
                type="button"
                aria-current={on ? 'true' : undefined}
                onClick={() => onChange(o.value)}
                className={`inline-flex min-h-13 shrink-0 items-center gap-2 whitespace-nowrap border-b-[3px] px-3 text-[0.9375rem] font-semibold transition-colors focus-visible:-outline-offset-2 ${
                  on ? 'border-deep-purple text-deep-purple' : 'border-transparent text-ink-soft hover:text-ink'
                }`}
              >
                {o.label}
              </button>
            )
          })}
        </nav>
        {/* For the mouse only: with the keyboard, Tab already reaches every tab. */}
        {(['left', 'right'] as const).map((side) => {
          const Icon = side === 'left' ? ChevronLeft : ChevronRight
          return (
            more[side] && (
              <button
                key={side}
                type="button"
                tabIndex={-1}
                aria-hidden
                onClick={() => strip.current?.scrollBy({ left: (side === 'left' ? -0.7 : 0.7) * strip.current.clientWidth, behavior: 'smooth' })}
                className={`absolute inset-y-0 grid w-10 place-items-center bg-inherit text-deep-purple ${side === 'left' ? 'left-0 border-r' : 'right-0 border-l'} border-line`}
              >
                <Icon className="size-5" />
              </button>
            )
          )
        })}
      </div>
    </>
  )
}

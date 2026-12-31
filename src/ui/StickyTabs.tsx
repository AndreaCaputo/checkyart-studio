import { useEffect, useRef, type ReactNode } from 'react'

/** Height of the top bar: the row sticks right below it. */
const TOP_BAR = 64

/**
 * One row of underlined tabs that scrolls sideways and stays under the top bar while the page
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
      <nav
        ref={strip}
        aria-label={label}
        className={`sticky top-16 z-10 flex overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
      >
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
    </>
  )
}

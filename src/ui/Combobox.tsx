import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useT } from '@/i18n'
import { inputClass } from './Field'

export interface ComboOption {
  value: string
  label: string
  /** Extra text matched by search but not displayed. */
  keywords?: string
  render?: ReactNode
}

/**
 * Searchable dropdown (ARIA combobox). `pinned` options always stay on top
 * (e.g. "New Client") and are never filtered out.
 */
export function Combobox({
  value,
  onChange,
  options,
  pinned = [],
  placeholder,
  emptyText,
}: {
  value: string | undefined
  onChange: (value: string) => void
  options: ComboOption[]
  pinned?: ComboOption[]
  placeholder?: string
  emptyText?: string
}) {
  const { t } = useT()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const selected = options.find((o) => o.value === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q ? options.filter((o) => `${o.label} ${o.keywords ?? ''}`.toLowerCase().includes(q)) : options
    return [...pinned, ...list]
  }, [options, pinned, query])

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const choose = (o: ComboOption) => {
    onChange(o.value)
    setOpen(false)
    setQuery('')
  }

  return (
    <div ref={root} className="relative">
      <div className="relative">
        <input
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          value={open ? query : (selected?.label ?? '')}
          placeholder={selected ? selected.label : (placeholder ?? t('common.select'))}
          onFocus={() => {
            setOpen(true)
            setActive(0)
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setOpen(true)
              setActive((a) => Math.min(a + 1, filtered.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter' && open && filtered[active]) {
              e.preventDefault()
              choose(filtered[active])
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
          className={`${inputClass} h-12 pr-10 font-medium`}
        />
        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-ink-soft pointer-events-none" />
      </div>
      {open && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute z-40 mt-1.5 w-full max-h-72 overflow-y-auto card p-1.5"
        >
          {filtered.length === 0 && <li className="px-3 py-2.5 text-sm text-ink-soft">{emptyText ?? t('common.noResults')}</li>}
          {filtered.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(o)}
              onMouseEnter={() => setActive(i)}
              className={`px-3 py-2.5 rounded-xl text-sm cursor-pointer ${
                i === active ? 'bg-lavender-light' : ''
              } ${o.value === value ? 'font-semibold text-deep-purple' : ''}`}
            >
              {o.render ?? o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

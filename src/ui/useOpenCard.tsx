/**
 * One card open at a time in a list: the others show their summary. A click outside, Esc or
 * "Done" closes it. Put `cardRef(id)` on the card element, both when open and closed.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { useT } from '@/i18n'

export function useOpenCard() {
  const [open, setOpen] = useState<string | null>(null)
  const el = useRef<HTMLElement | null>(null)
  const justSet = useRef(false)
  const downInside = useRef(false)

  /** For click handlers: the click that opens a card must not close it again. */
  const toggle = useCallback((id: string | null) => {
    justSet.current = true
    setOpen(id)
  }, [])

  useEffect(() => {
    // Listen for `click`, not `pointerdown`: closing earlier would move the page under the
    // pointer and the click on the next control would be lost. The app root rather than the
    // document, because iOS sends no click to the document for taps on plain areas.
    const root = document.getElementById('root') ?? document.body
    const inside = (e: Event) => !!el.current && e.composedPath().includes(el.current)
    const onDown = (e: Event) => {
      downInside.current = inside(e)
    }
    const onClick = (e: Event) => {
      // Text selected by dragging out of the card ends with a click outside: ignore it.
      if (!justSet.current && !downInside.current && !inside(e)) setOpen(null)
      justSet.current = false
      downInside.current = false
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null)
    root.addEventListener('pointerdown', onDown, true)
    root.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      root.removeEventListener('pointerdown', onDown, true)
      root.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const cardRef = (id: string) =>
    open === id
      ? (node: HTMLElement | null) => {
          el.current = node
        }
      : undefined

  return { open, toggle, setOpen, cardRef }
}

export function DoneButton({ onClick }: { onClick: () => void }) {
  const { t } = useT()
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 items-center gap-1.5 justify-self-end rounded-full px-4 text-sm font-semibold text-deep-purple hover:bg-lavender-light"
    >
      <Check className="size-4" /> {t('common.done')}
    </button>
  )
}

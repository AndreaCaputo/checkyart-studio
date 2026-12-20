import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Check, MoreHorizontal, X } from 'lucide-react'
import { useT } from '@/i18n'
import { SERVICE_STATUS_LABEL, type Service, type ServiceCategory, type ServiceStatus } from '@/db/types'
import { inputClass } from '@/ui/Field'
import { Thumb } from '@/ui/misc'

/* ---------------- Drag handle (six dots) ---------------- */

export function DragHandle({ label, active, ...rest }: { label: string; active?: boolean } & ComponentProps<'button'>) {
  const { t } = useT()
  return (
    <button
      type="button"
      aria-label={label}
      title={t('catalog.parts.dragTitle')}
      className={`grid place-items-center w-9 min-h-11 self-stretch shrink-0 rounded-xl text-soft-purple transition-colors hover:bg-lavender-light hover:text-deep-purple select-none ${
        active ? 'bg-lavender text-deep-purple' : ''
      }`}
      {...rest}
    >
      <svg viewBox="0 0 12 20" className="w-3 h-5" fill="currentColor" aria-hidden>
        <circle cx="3" cy="4" r="1.6" />
        <circle cx="9" cy="4" r="1.6" />
        <circle cx="3" cy="10" r="1.6" />
        <circle cx="9" cy="10" r="1.6" />
        <circle cx="3" cy="16" r="1.6" />
        <circle cx="9" cy="16" r="1.6" />
      </svg>
    </button>
  )
}

/* ---------------- Dropdown menu ---------------- */

export interface MenuItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  hint?: string
}

/** Three-dot menu. Items may be grouped with a `section` label. */
export function Menu({ label, sections }: { label: string; sections: { title?: string; items: MenuItem[] }[] }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`grid place-items-center size-11 rounded-full transition-colors ${
          open ? 'bg-lavender text-deep-purple' : 'text-ink-soft hover:bg-lavender-light hover:text-deep-purple'
        }`}
      >
        <MoreHorizontal className="size-5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-1.5 z-40 w-64 max-h-[70vh] overflow-y-auto card p-1.5">
          {sections.map((sec, si) => (
            <div key={si} className={si ? 'mt-1 pt-1 border-t border-line' : ''}>
              {sec.title && <p className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-ink-soft">{sec.title}</p>}
              {sec.items.map((it) => (
                <button
                  key={it.label}
                  type="button"
                  role="menuitem"
                  disabled={it.disabled}
                  title={it.hint}
                  onClick={() => {
                    setOpen(false)
                    it.onSelect()
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 min-h-11 text-left text-sm font-medium transition-colors disabled:opacity-45 disabled:pointer-events-none ${
                    it.danger ? 'text-rose-ink hover:bg-rose/50' : 'text-ink hover:bg-lavender-light'
                  }`}
                >
                  {it.icon}
                  <span className="flex-1">{it.label}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------------- Side panel ---------------- */

/** Right-hand drawer on <dialog> (full screen on phones). */
export function SidePanel({
  open,
  title,
  eyebrow,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean
  title: string
  eyebrow?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  const { t } = useT()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      style={{ width: `min(${wide ? '46rem' : '38rem'}, 100vw)` }}
      className="m-0 ml-auto h-dvh max-h-dvh max-w-none p-0 bg-surface border-l border-line shadow-2xl backdrop:bg-scrim/30 backdrop:backdrop-blur-sm sm:rounded-l-[var(--radius-card)]"
    >
      {open && (
        <div className="flex flex-col h-full">
          <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-line">
            <div className="min-w-0">
              {eyebrow && <div className="text-xs font-bold uppercase tracking-[0.16em] text-deep-purple mb-1">{eyebrow}</div>}
              <h2 className="text-2xl font-semibold leading-tight">{title}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="grid place-items-center size-11 shrink-0 rounded-full text-ink-soft hover:bg-lavender-light hover:text-ink"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="flex flex-wrap items-center gap-2 px-6 py-4 border-t border-line bg-canvas/70 pb-safe">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}

/* ---------------- Service status ---------------- */

export const STATUS_TONE: Record<ServiceStatus, string> = {
  open: 'bg-mint text-mint-ink',
  closed: 'bg-peach text-peach-ink',
  draft: 'bg-butter text-butter-ink',
  archived: 'bg-canvas text-ink-soft',
}

const EDITABLE: ServiceStatus[] = ['open', 'closed', 'draft']

/** Segmented Open / Closed / Draft control (direct change). */
export function StatusSwitch({ value, onChange, compact }: { value: ServiceStatus; onChange: (s: ServiceStatus) => void; compact?: boolean }) {
  const { t } = useT()
  return (
    <div role="radiogroup" aria-label={t('catalog.parts.serviceStatus')} className="inline-flex rounded-full bg-canvas border border-line p-0.5">
      {EDITABLE.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          onClick={() => value !== s && onChange(s)}
          className={`rounded-full ${compact ? 'px-2.5 min-h-10 text-xs' : 'px-3.5 min-h-10 text-sm'} font-semibold transition-colors ${
            value === s ? `${STATUS_TONE[s]} shadow-sm` : 'text-ink-soft hover:text-ink'
          }`}
        >
          {SERVICE_STATUS_LABEL[s]}
        </button>
      ))}
    </div>
  )
}

/* ---------------- Cover with graphic fallback ---------------- */

const FALLBACK_TONES = ['from-lavender to-sky', 'from-peach to-rose', 'from-mint to-sky', 'from-butter to-peach', 'from-lavender to-rose']

export function ServiceCover({ service, fallbackFileId, className = '' }: { service: Pick<Service, 'id' | 'name' | 'prefix' | 'coverFileId'>; fallbackFileId?: string; className?: string }) {
  const fileId = service.coverFileId ?? fallbackFileId
  if (fileId) return <Thumb fileId={fileId} alt={service.name} fit="cover" className={`aspect-video !rounded-xl ${className}`} />
  const tone = FALLBACK_TONES[[...service.id].reduce((a, c) => a + c.charCodeAt(0), 0) % FALLBACK_TONES.length]
  return (
    <span aria-hidden className={`relative grid place-items-center aspect-video rounded-xl bg-linear-to-br ${tone} overflow-hidden shrink-0 ${className}`}>
      <span className="absolute -right-2 -bottom-3 text-5xl text-surface/50">✦</span>
      <span className="font-display text-lg font-semibold tracking-wide text-deep-purple">{service.prefix || '—'}</span>
    </span>
  )
}

/* ---------------- Searchable multi-select of services ---------------- */

export function ServicePicker({
  value,
  onChange,
  services,
  categories,
}: {
  value: string[]
  onChange: (ids: string[]) => void
  services: Service[]
  categories: ServiceCategory[]
}) {
  const { t } = useT()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories])
  const byId = useMemo(() => new Map(services.map((s) => [s.id, s])), [services])

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  const q = query.trim().toLowerCase()
  const options = services.filter(
    (s) => (s.status !== 'archived' || value.includes(s.id)) && (!q || `${s.name} ${s.prefix} ${catName.get(s.categoryId) ?? ''}`.toLowerCase().includes(q)),
  )
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])

  return (
    <div ref={root} className="relative grid gap-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((id) => {
            const s = byId.get(id)
            return (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-lavender-light pl-3 pr-1 min-h-9 text-sm font-semibold text-deep-purple">
                {s ? s.name : t('catalog.parts.serviceDeleted')}
                {s && <span className="text-xs font-bold text-deep-purple/60">{s.prefix}</span>}
                <button
                  type="button"
                  aria-label={t('catalog.parts.removeFrom', { name: s?.name ?? t('catalog.parts.serviceLower') })}
                  onClick={() => toggle(id)}
                  className="grid place-items-center size-8 rounded-full hover:bg-lavender"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            )
          })}
        </div>
      )}
      <input
        role="combobox"
        aria-expanded={open}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        placeholder={value.length ? t('catalog.parts.addAnother') : t('catalog.parts.searchService')}
        className={`${inputClass} h-11`}
      />
      {open && (
        <ul role="listbox" aria-multiselectable className="absolute left-0 right-0 top-full z-40 mt-1 max-h-72 overflow-y-auto card p-1.5">
          {options.length === 0 && <li className="px-3 py-2.5 text-sm text-ink-soft">{t('catalog.parts.noServiceFound')}</li>}
          {options.map((s) => {
            const on = value.includes(s.id)
            return (
              <li
                key={s.id}
                role="option"
                aria-selected={on}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  toggle(s.id)
                  setQuery('')
                }}
                className={`flex items-center gap-3 rounded-xl px-3 min-h-11 text-sm cursor-pointer hover:bg-lavender-light ${on ? 'font-semibold text-deep-purple' : ''}`}
              >
                <span className={`grid place-items-center size-5 rounded-md border ${on ? 'bg-deep-purple border-deep-purple text-on-accent' : 'border-line bg-surface'}`}>
                  {on && <Check className="size-3.5" />}
                </span>
                <span className="flex-1">{s.name}</span>
                <span className="text-xs text-ink-soft">
                  {catName.get(s.categoryId) ?? '—'} · {s.prefix}
                  {s.status !== 'open' && ` · ${SERVICE_STATUS_LABEL[s.status]}`}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

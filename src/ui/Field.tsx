import { useT } from '@/i18n'
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

export const inputClass =
  'w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-soft/60 outline-none transition-colors focus:border-deep-purple focus:ring-2 focus:ring-lavender disabled:bg-canvas disabled:text-ink-soft'

export function Field({
  label,
  hint,
  error,
  children,
  className = '',
  group = false,
}: {
  /** Render a <div role="group"> instead of a <label>: needed for widgets with buttons
   * inside (a label forwards every click to its first button). */
  group?: boolean
  label: string
  hint?: string
  error?: string
  children: ReactNode
  className?: string
}) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag role={group ? 'group' : undefined} aria-label={group ? label : undefined} className={`grid grid-rows-[1fr_auto] gap-1.5 text-sm ${className}`}>
      {/* Note and error sit under the title; the first row takes the spare height, so side by side titles and inputs stay aligned. */}
      <span className="grid content-start gap-0.5">
        <span className="font-semibold text-ink">{label}</span>
        {hint && <span className="text-xs text-ink-soft">{hint}</span>}
        {error && <span className="text-xs font-medium text-rose-ink">{error}</span>}
      </span>
      {children}
    </Tag>
  )
}

export function Input({ className = '', ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${inputClass} h-11 ${className}`} {...rest} />
}

export function Textarea({ className = '', ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${inputClass} py-2.5 min-h-24 resize-y ${className}`} {...rest} />
}

export function Select({ className = '', children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${inputClass} h-11 pr-8 ${className}`} {...rest}>
      {children}
    </select>
  )
}

export function Checkbox({
  label,
  checked,
  onChange,
  description,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  description?: string
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition-colors ${
        checked ? 'border-deep-purple bg-lavender-light' : 'border-line bg-surface hover:border-soft-purple'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-5 accent-deep-purple shrink-0"
      />
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {description && <span className="block text-xs text-ink-soft mt-0.5">{description}</span>}
      </span>
    </label>
  )
}

/** Search box with icon slot. */
export function SearchInput({
  value,
  onChange,
  placeholder,
  className = '',
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
}) {
  const { t } = useT()
  return (
    <div className={`relative ${className}`}>
      <svg
        viewBox="0 0 24 24"
        className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-ink-soft pointer-events-none"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t('common.search')}
        className={`${inputClass} h-11 pl-9`}
      />
    </div>
  )
}

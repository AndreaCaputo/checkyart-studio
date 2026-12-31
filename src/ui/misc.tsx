import { ORDER_STATUS_LABEL, type OrderStatus } from '@/db/types'
import { useFileUrl } from './useFileUrl'

export { EmptyState, Tag } from './plain'

const STATUS_TONE: Record<OrderStatus, string> = {
  draft: 'bg-canvas text-ink-soft border-line',
  pending: 'bg-butter text-butter-ink border-butter',
  in_progress: 'bg-lavender text-deep-purple border-lavender',
  ready_for_review: 'bg-sky text-sky-ink border-sky',
  completed: 'bg-mint text-mint-ink border-mint',
  delivered: 'bg-mint text-mint-ink border-mint-ink/30',
  archived: 'bg-surface text-ink-soft border-line',
}

export function StatusPill({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_TONE[status]}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {ORDER_STATUS_LABEL[status]}
    </span>
  )
}

/** Segmented tabs. */
export function Tabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; count?: number }[]
}) {
  return (
    <div role="tablist" className="inline-flex flex-wrap gap-1 rounded-full bg-lavender-light p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-4 h-9 text-sm font-semibold transition-colors ${
            value === o.value ? 'bg-surface text-deep-purple shadow-sm' : 'text-ink-soft hover:text-ink'
          }`}
        >
          {o.label}
          {o.count !== undefined && <span className="ml-1.5 text-xs font-medium tabular-nums">{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** Thumbnail from a stored file id, with lavender placeholder. */
export function Thumb({
  fileId,
  alt = '',
  className = 'size-12',
  fit = 'contain',
}: {
  fileId?: string
  alt?: string
  className?: string
  fit?: 'contain' | 'cover'
}) {
  const url = useFileUrl(fileId)
  return (
    <span className={`block overflow-hidden rounded-xl bg-lavender-light shrink-0 ${className}`}>
      {url ? (
        <img src={url} alt={alt} className={`size-full ${fit === 'cover' ? 'object-cover' : 'object-contain'}`} draggable={false} />
      ) : (
        <span className="grid place-items-center size-full text-soft-purple text-lg">✦</span>
      )}
    </span>
  )
}

/** Color swatch chip. */
export function Swatch({ hex, size = 'size-8' }: { hex: string; size?: string }) {
  return <span className={`inline-block rounded-lg border border-ink/10 ${size}`} style={{ background: hex }} title={hex} />
}

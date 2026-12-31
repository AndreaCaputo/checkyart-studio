/** Pieces with no database behind them, shared with the public site. */
import type { ComponentType, ReactNode } from 'react'

export function Tag({ children, tone = 'lavender' }: { children: ReactNode; tone?: 'lavender' | 'mint' | 'peach' | 'sky' | 'butter' | 'rose' | 'plain' }) {
  const t = {
    lavender: 'bg-lavender-light text-deep-purple',
    mint: 'bg-mint text-mint-ink',
    peach: 'bg-peach text-peach-ink',
    sky: 'bg-sky text-sky-ink',
    butter: 'bg-butter text-butter-ink',
    rose: 'bg-rose text-rose-ink',
    plain: 'bg-canvas text-ink-soft',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${t}`}>{children}</span>
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="card flex flex-col items-center text-center gap-3 px-6 py-14">
      <span className="grid place-items-center size-14 rounded-3xl bg-lavender text-deep-purple">
        <Icon className="size-7" />
      </span>
      <h3 className="text-xl font-semibold">{title}</h3>
      {description && <p className="text-sm text-ink-soft max-w-md">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

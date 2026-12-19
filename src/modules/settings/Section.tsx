import type { ComponentType, ReactNode } from 'react'

export function Section({
  icon: Icon,
  title,
  description,
  children,
  className = '',
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  description?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`card p-6 ${className}`}>
      <div className="flex items-start gap-3 mb-5">
        <span className="grid place-items-center size-10 rounded-2xl bg-lavender-light text-deep-purple shrink-0">
          <Icon className="size-5" />
        </span>
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {description && <p className="text-sm text-ink-soft mt-0.5">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

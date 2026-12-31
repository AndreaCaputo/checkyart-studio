import type { ComponentType, ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

type Icon = ComponentType<{ className?: string }>

const IconBox = ({ icon: Icon }: { icon: Icon }) => (
  <span className="grid place-items-center size-10 rounded-2xl bg-lavender-light text-deep-purple shrink-0">
    <Icon className="size-5" />
  </span>
)

/** A card that is always open. */
export function Section({ icon, title, description, children }: { icon: Icon; title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-3 mb-5">
        <IconBox icon={icon} />
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {description && <p className="text-sm text-ink-soft mt-0.5">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

/** A card opened with its arrow; closed, it shows what is set inside. */
export function FoldSection({
  icon,
  title,
  summary,
  description,
  open,
  onToggle,
  children,
}: {
  icon: Icon
  title: string
  summary: ReactNode
  description?: ReactNode
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section className="card overflow-clip">
      <h2 className="font-sans">
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-3 p-5 text-left transition-colors hover:bg-lavender-light/40 sm:px-6">
          <IconBox icon={icon} />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg font-semibold">{title}</span>
            <span className="block text-sm text-ink-soft">{open ? description : summary}</span>
          </span>
          <ChevronDown className={`size-5 shrink-0 text-ink-soft transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </h2>
      {open && <div className="px-5 pb-5 sm:px-6 sm:pb-6">{children}</div>}
    </section>
  )
}

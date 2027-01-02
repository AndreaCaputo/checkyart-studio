/** Pieces shared by the pages of the public site. */
import type { ComponentType, CSSProperties, ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import type { StudioStatus } from '@/db/types'
import type { ShowcaseData, ShowcaseService } from '@/lib/showcase'
import type { SiteText } from './text'

export type SiteRoute = { page: 'portfolio' | 'about' | 'search' | 'terms' } | { page: 'services'; id?: string; /** The request page of that service. */ compose?: boolean }
/** Draws a published image: a plain file on the site, a fresh signed copy in the preview. */
export type SiteImage = ComponentType<{ path: string; alt: string; className?: string; style?: CSSProperties }>

export const TONE: Record<StudioStatus, { dot: string; pill: string }> = {
  open: { dot: 'bg-mint-ink', pill: 'bg-mint text-mint-ink' },
  waitlist: { dot: 'bg-butter-ink', pill: 'bg-butter text-butter-ink' },
  closed: { dot: 'bg-rose-ink', pill: 'bg-rose text-rose-ink' },
}
export const WIDTH = 'mx-auto w-full max-w-6xl px-4 sm:px-6'
/** Top bar and home: nearly the whole screen, with a small margin. */
export const WIDE = 'mx-auto w-full max-w-[118rem] px-4 sm:px-6'
export const PILL = 'inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors'
export const SOFT = 'bg-lavender-light text-deep-purple hover:bg-lavender'
export const STRONG = 'bg-deep-purple text-on-accent hover:bg-deep-purple-dark'
export const EYEBROW = 'text-sm font-bold uppercase tracking-[0.18em] text-deep-purple'

export function StatusPill({ status, big, className = '', children }: { status: StudioStatus; big?: boolean; className?: string; children: ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-semibold ${big ? 'min-h-11 justify-center gap-2.5 px-5 text-base' : 'gap-1.5 px-3 py-1 text-xs'} ${TONE[status].pill} ${className}`}>
      <span className={`${big ? 'size-2.5' : 'size-2'} rounded-full ${TONE[status].dot}`} aria-hidden /> {children}
    </span>
  )
}

/** The pill with the chosen part in white, as in the studio. */
export function Segments<T extends string>({ value, options, onChange, current, className = '' }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; current: 'page' | 'pressed'; className?: string }) {
  return (
    <div className={`flex rounded-full bg-lavender-light p-1 ${className}`}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-current={current === 'page' && on ? 'page' : undefined}
            aria-pressed={current === 'pressed' ? on : undefined}
            onClick={() => onChange(o.value)}
            className={`h-10 min-w-10 flex-1 rounded-full px-2 text-sm sm:px-4 font-semibold transition-colors ${on ? 'bg-surface text-deep-purple shadow-sm' : 'text-ink-soft hover:text-ink'}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export const Links = ({ data }: { data: ShowcaseData['artist']['links'] }) =>
  data.map((l) => (
    <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className={`${PILL} ${SOFT}`}>
      <span className="truncate">{l.label}</span> <ExternalLink className="size-3.5 shrink-0" aria-hidden />
    </a>
  ))

export function slotsText({ slots }: ShowcaseService, status: StudioStatus, t: SiteText['t']) {
  if (!slots || status === 'closed') return ''
  return t(slots.free === 1 ? 'site.slots_one' : 'site.slots_other', { n: slots.free, total: slots.total })
}

export const Block = ({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) => (
  <section className={`card grid grid-cols-1 content-start gap-3 p-5 sm:p-6 ${className}`}>
    <h2 className="text-xl font-semibold">{title}</h2>
    {children}
  </section>
)

/** Stays at the bottom of phones and tablets, and stops before the footer. */
export const BottomBar = ({ label, value, small, children }: { label: string; value: string; small?: boolean; children: ReactNode }) => (
  <div className="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-line bg-surface pb-safe sm:-mx-6 lg:hidden">
    <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
      <p className="min-w-0 leading-tight">
        <span className="block truncate text-xs text-ink-soft">{label}</span>
        <span className={`font-display font-semibold text-deep-purple ${small ? 'text-sm' : 'text-xl'}`}>{value}</span>
      </p>
      {children}
    </div>
  </div>
)

/** Numbered steps, side by side where there is room. */
export const Steps = ({ items, from = 1, className }: { items: { title: string; body: string }[]; from?: number; className: string }) => (
  <ol start={from} className={`grid gap-4 ${className}`}>
    {items.map((x, i) => (
      <li key={x.title} className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface font-display text-lg font-semibold text-deep-purple" aria-hidden>{i + from}</span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{x.title}</span>
          <span className="block text-sm">{x.body}</span>
        </span>
      </li>
    ))}
  </ol>
)

/** What the client can expect once the request is sent. Payment rules are in the artist's terms. */
export const afterSteps = (t: SiteText['t'], name: string, waitlist: boolean) =>
  (['confirm', 'pay', 'sketch', 'final'] as const).map((x) => ({ title: t(`site.after.${x}`), body: t(x === 'confirm' && waitlist ? 'site.after.confirm.waitlist' : `site.after.${x}.body`, { name }) }))

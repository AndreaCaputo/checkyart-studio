import type { ThemeInfo } from '@/lib/themes'

/**
 * Live swatch: a tiny page rendered with data-theme={id}, so it shows the theme's
 * real CSS variables (no colour values duplicated here).
 */
export function ThemeSwatch({ theme }: { theme: ThemeInfo }) {
  return (
    <div data-theme={theme.id} className="bg-canvas text-ink rounded-xl border border-line p-2.5 flex gap-2" aria-hidden>
      <div className="w-5 rounded-md bg-lavender-light flex flex-col items-center gap-1 py-1.5">
        <span className="size-2 rounded-full bg-deep-purple" />
        <span className="size-2 rounded-full bg-soft-purple" />
        <span className="size-2 rounded-full bg-lavender" />
      </div>
      <div className="flex-1 min-w-0 rounded-md bg-surface border border-line p-2 space-y-1.5">
        <div className="h-1.5 w-3/4 rounded-full bg-ink" />
        <div className="h-1.5 w-1/2 rounded-full bg-ink-soft" />
        <div className="flex items-center gap-1">
          <span className="h-3 px-2 rounded-full bg-deep-purple text-on-accent text-[8px] leading-3 font-bold">Aa</span>
          <span className="size-1.5 rounded-full bg-rose-ink" />
          <span className="size-1.5 rounded-full bg-butter-ink" />
          <span className="size-1.5 rounded-full bg-peach-ink" />
        </div>
      </div>
    </div>
  )
}

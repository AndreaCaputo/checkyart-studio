import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Paintbrush } from 'lucide-react'
import { db } from '@/db/db'
import { THEMES, parseStoredTheme, setTheme, type ThemeInfo } from '@/app/theme'
import { useToast } from '@/ui/Toast'
import { useT, type TKey } from '@/i18n'
import { Section } from './Section'

/**
 * Live swatch: a tiny page rendered with data-theme={id}, so it shows the theme's
 * real CSS variables (no colour values duplicated here).
 */
function ThemeSwatch({ theme }: { theme: ThemeInfo }) {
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

export function AppearanceSection() {
  const toast = useToast()
  const { t: tr } = useT()
  const row = useLiveQuery(() => db.settings.get('theme'), [], null)
  const current = row === null ? null : parseStoredTheme(row?.value)

  async function choose(t: ThemeInfo) {
    try {
      await setTheme(t.id)
    } catch (e) {
      toast(tr('settings.appearance.saveError', { error: (e as Error).message }), 'error')
    }
  }

  return (
    <Section className="lg:col-span-2" icon={Paintbrush} title={tr('settings.appearance.title')} description={tr('settings.appearance.description')}>
      <div role="radiogroup" aria-label={tr('settings.appearance.aria')} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {THEMES.map((t) => {
          const on = current === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choose(t)}
              className={`text-left rounded-2xl border-2 p-2 transition-colors ${
                on ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'
              }`}
            >
              <ThemeSwatch theme={t} />
              <span className="flex items-center justify-between gap-2 mt-2 px-1">
                <span className="text-sm font-semibold">{tr(`settings.theme.${t.id}.label` as TKey)}</span>
                {on && (
                  <span className="grid place-items-center size-5 rounded-full bg-deep-purple text-on-accent">
                    <Check className="size-3.5" />
                  </span>
                )}
              </span>
              <span className="block px-1 text-xs text-ink-soft leading-snug">{tr(`settings.theme.${t.id}.description` as TKey)}</span>
            </button>
          )
        })}
      </div>
    </Section>
  )
}

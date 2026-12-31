import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Paintbrush } from 'lucide-react'
import { db } from '@/db/db'
import { THEMES, parseStoredTheme, setTheme, type ThemeInfo } from '@/app/theme'
import { ThemeSwatch } from '@/ui/ThemeSwatch'
import { useToast } from '@/ui/Toast'
import { useT, type TKey } from '@/i18n'
import { Section } from './Section'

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
    <Section icon={Paintbrush} title={tr('settings.appearance.title')} description={tr('settings.appearance.description')}>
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

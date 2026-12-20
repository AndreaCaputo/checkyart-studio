import { Languages } from 'lucide-react'
import { setLanguage } from '@/db/settings'
import { LANGUAGES, useT, type Lang } from '@/i18n'
import { useToast } from '@/ui/Toast'
import { Section } from './Section'

/** Settings → Language. Saved in the `settings` table (key `language`); the UI switches live. */
export function LanguageSection() {
  const { t, lang } = useT()
  const toast = useToast()

  async function choose(next: Lang) {
    if (next === lang) return
    try {
      await setLanguage(next)
    } catch (e) {
      toast(t('common.error', { message: (e as Error).message }), 'error')
    }
  }

  return (
    <Section icon={Languages} title={t('settings.language.title')} description={t('settings.language.description')}>
      <div role="radiogroup" aria-label={t('common.language')} className="flex flex-wrap gap-2">
        {LANGUAGES.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={l === lang}
            onClick={() => choose(l)}
            className={`h-11 rounded-xl border px-4 text-sm font-semibold transition-colors ${
              l === lang ? 'border-deep-purple bg-lavender-light text-deep-purple' : 'border-line bg-canvas text-ink-soft hover:text-ink'
            }`}
          >
            {t(`common.language.${l}`)}
          </button>
        ))}
      </div>
    </Section>
  )
}

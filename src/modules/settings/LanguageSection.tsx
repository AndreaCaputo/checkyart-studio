import { Languages } from 'lucide-react'
import { setLanguage } from '@/db/settings'
import { LANGUAGES, useT, type Lang } from '@/i18n'
import { useToast } from '@/ui/Toast'
import { Section } from './Section'

/** Settings → Look. Saved in the `settings` table (key `language`); the UI switches live. */
export function LanguageSection({ onBeforeSwitch, onFailed }: { onBeforeSwitch: () => void; onFailed: () => void }) {
  const { t, lang } = useT()
  const toast = useToast()

  async function choose(next: Lang) {
    if (next === lang) return
    onBeforeSwitch()
    try {
      await setLanguage(next)
    } catch (e) {
      onFailed()
      toast(t('common.error', { message: (e as Error).message }), 'error')
    }
  }

  return (
    <Section icon={Languages} title={t('settings.language.title')} description={t('settings.language.description')}>
      <div role="radiogroup" aria-label={t('common.language')} className="inline-flex gap-1 rounded-full bg-lavender-light p-1">
        {LANGUAGES.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={l === lang}
            onClick={() => choose(l)}
            className={`h-11 rounded-full px-5 text-sm font-semibold transition-colors ${
              l === lang ? 'bg-deep-purple text-on-accent shadow-sm' : 'text-ink-soft hover:text-ink'
            }`}
          >
            {t(`common.language.${l}`)}
          </button>
        ))}
      </div>
    </Section>
  )
}

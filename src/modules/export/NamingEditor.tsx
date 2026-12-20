import { useEffect, useState } from 'react'
import { RotateCcw, Save } from 'lucide-react'
import { useT, type TKey } from '@/i18n'
import { Button } from '@/ui/Button'
import { Field, Input } from '@/ui/Field'
import { useToast } from '@/ui/Toast'
import { DEFAULT_NAMING, NAMING_TOKENS, renderPattern, validatePattern, type NamingSettings } from './naming'
import { resetNaming, saveNaming } from './namingSettings'


/** Editor of the naming patterns, saved in settings ('exportNaming'). */
export function NamingEditor({ value, clientName, disabled = false }: { value: NamingSettings; clientName: string; disabled?: boolean }) {
  const { t } = useT()
  const toast = useToast()
  const [draft, setDraft] = useState(value)
  const [focus, setFocus] = useState<keyof NamingSettings>('emote')
  useEffect(() => setDraft(value), [value])

  const errors = { emote: validatePattern(draft.emote), badge: validatePattern(draft.badge) }
  const dirty = draft.emote !== value.emote || draft.badge !== value.badge
  const sample = { client: clientName || 'LunaVtuber', platform: 'Twitch', index: '01' }

  const insert = (token: string) => setDraft((d) => ({ ...d, [focus]: `${d[focus]}${d[focus] && !/[_\-]$/.test(d[focus]) ? '_' : ''}{${token}}` }))

  return (
    <div className="grid gap-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field
          label={t('export.naming.emotes')}
          error={errors.emote}
          hint={t('export.naming.example', { name: renderPattern(draft.emote, { ...sample, name: 'Eating', code: 'E01', size: 112 }) })}
        >
          <Input value={draft.emote} onFocus={() => setFocus('emote')} onChange={(e) => setDraft({ ...draft, emote: e.target.value })} spellCheck={false} />
        </Field>
        <Field
          label={t('export.naming.badges')}
          error={errors.badge}
          hint={t('export.naming.example', { name: renderPattern(draft.badge, { ...sample, name: 'Badge', code: 'B01', size: 72, tier: 'Level1' }) })}
        >
          <Input value={draft.badge} onFocus={() => setFocus('badge')} onChange={(e) => setDraft({ ...draft, badge: e.target.value })} spellCheck={false} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label={t('export.naming.tokensLabel')}>
        {NAMING_TOKENS.map((tok) => (
          <button
            key={tok}
            type="button"
            onClick={() => insert(tok)}
            className="rounded-full border border-line bg-surface px-3 h-11 text-xs font-semibold text-deep-purple hover:border-soft-purple"
            title={t('export.naming.insertTitle', { token: `{${tok}}`, target: focus === 'emote' ? t('export.naming.emotes') : t('export.naming.badges') })}
          >
            {`{${tok}}`} <span className="font-normal text-ink-soft">{t(`export.naming.token.${tok}` as TKey)}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-ink-soft">
        {t('export.naming.help')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          icon={<Save className="size-4" />}
          disabled={disabled || !dirty || !!errors.emote || !!errors.badge}
          onClick={async () => {
            await saveNaming(draft)
            toast(t('export.naming.saved'))
          }}
        >
          {t('export.naming.save')}
        </Button>
        <Button
          variant="ghost"
          icon={<RotateCcw className="size-4" />}
          disabled={disabled || (value.emote === DEFAULT_NAMING.emote && value.badge === DEFAULT_NAMING.badge && !dirty)}
          onClick={async () => {
            await resetNaming()
            setDraft(DEFAULT_NAMING)
            toast(t('export.naming.reset'))
          }}
        >
          {t('export.formats.reset')}
        </Button>
      </div>
    </div>
  )
}

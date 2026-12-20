import { useEffect, useState } from 'react'
import { RotateCcw, Save } from 'lucide-react'
import { Button } from '@/ui/Button'
import { Field, Input } from '@/ui/Field'
import { useToast } from '@/ui/Toast'
import { DEFAULT_NAMING, NAMING_TOKENS, renderPattern, validatePattern, type NamingSettings } from './naming'
import { resetNaming, saveNaming } from './namingSettings'

const TOKEN_HELP: Record<(typeof NAMING_TOKENS)[number], string> = {
  client: 'nome cliente',
  name: 'nome espressione',
  code: 'codice asset',
  size: 'dimensione px',
  platform: 'piattaforma',
  tier: 'tier badge',
  index: 'numero (01…)',
}

/** Editor of the naming patterns, saved in settings ('exportNaming'). */
export function NamingEditor({ value, clientName, disabled = false }: { value: NamingSettings; clientName: string; disabled?: boolean }) {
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
          label="Emotes"
          error={errors.emote}
          hint={`Es. ${renderPattern(draft.emote, { ...sample, name: 'Eating', code: 'E01', size: 112 })}.png`}
        >
          <Input value={draft.emote} onFocus={() => setFocus('emote')} onChange={(e) => setDraft({ ...draft, emote: e.target.value })} spellCheck={false} />
        </Field>
        <Field
          label="Badges"
          error={errors.badge}
          hint={`Es. ${renderPattern(draft.badge, { ...sample, name: 'Badge', code: 'B01', size: 72, tier: 'Level1' })}.png`}
        >
          <Input value={draft.badge} onFocus={() => setFocus('badge')} onChange={(e) => setDraft({ ...draft, badge: e.target.value })} spellCheck={false} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label="Token disponibili">
        {NAMING_TOKENS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => insert(t)}
            className="rounded-full border border-line bg-surface px-3 h-11 text-xs font-semibold text-deep-purple hover:border-soft-purple"
            title={`Aggiungi {${t}} al pattern ${focus === 'emote' ? 'Emotes' : 'Badges'}`}
          >
            {`{${t}}`} <span className="font-normal text-ink-soft">{TOKEN_HELP[t]}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-ink-soft">
        Gli spazi nei valori vengono rimossi (Luna Vtuber → LunaVtuber); i caratteri non validi su Windows vengono tolti e i
        nomi doppi ricevono _2, _3. Se una piattaforma ha un solo formato badge, {'{size}'} resta vuoto; se ne ha più di uno e il pattern non contiene {'{size}'}, viene aggiunto in coda.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          icon={<Save className="size-4" />}
          disabled={disabled || !dirty || !!errors.emote || !!errors.badge}
          onClick={async () => {
            await saveNaming(draft)
            toast('Naming salvato')
          }}
        >
          Save naming
        </Button>
        <Button
          variant="ghost"
          icon={<RotateCcw className="size-4" />}
          disabled={disabled || (value.emote === DEFAULT_NAMING.emote && value.badge === DEFAULT_NAMING.badge && !dirty)}
          onClick={async () => {
            await resetNaming()
            setDraft(DEFAULT_NAMING)
            toast('Naming ripristinato')
          }}
        >
          Reset to default
        </Button>
      </div>
    </div>
  )
}

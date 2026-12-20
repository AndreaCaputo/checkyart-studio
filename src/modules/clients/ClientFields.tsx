import { Plus, X } from 'lucide-react'
import { Button } from '@/ui/Button'
import { Field, Input, Textarea } from '@/ui/Field'
import { useT } from '@/i18n'
import type { ClientErrors, ClientFormValues } from './clientLogic'

/** Shared field grid for the client forms (inline quick form and edit modal). */
export function ClientFields({
  v,
  set,
  errors,
  showEmail,
  autoFocus,
}: {
  v: ClientFormValues
  set: <K extends keyof ClientFormValues>(k: K, val: ClientFormValues[K]) => void
  errors: ClientErrors
  showEmail?: boolean
  autoFocus?: boolean
}) {
  const { t } = useT()
  const setOther = (i: number, val: string) => set('other', v.other.map((x, j) => (j === i ? val : x)))
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t('clients.fields.name')} error={errors.name} className="sm:col-span-2">
        <Input value={v.name} onChange={(e) => set('name', e.target.value)} autoFocus={autoFocus} placeholder={t('clients.fields.namePlaceholder')} />
      </Field>
      <Field label="VGen" error={errors.vgen}>
        <Input value={v.vgen} onChange={(e) => set('vgen', e.target.value)} placeholder={t('clients.fields.vgenPlaceholder')} inputMode="url" autoCapitalize="none" />
      </Field>
      <Field label="Twitch" error={errors.twitch}>
        <Input value={v.twitch} onChange={(e) => set('twitch', e.target.value)} placeholder={t('clients.fields.twitchPlaceholder')} inputMode="url" autoCapitalize="none" />
      </Field>
      <Field label="Instagram" error={errors.instagram}>
        <Input value={v.instagram} onChange={(e) => set('instagram', e.target.value)} placeholder={t('clients.fields.instagramPlaceholder')} inputMode="url" autoCapitalize="none" />
      </Field>
      <Field label={t('clients.fields.discord')}>
        <Input value={v.discord} onChange={(e) => set('discord', e.target.value)} placeholder={t('clients.fields.discordPlaceholder')} autoCapitalize="none" />
      </Field>
      {showEmail && (
        <Field label={t('clients.fields.email')} error={errors.email} className="sm:col-span-2">
          <Input type="email" value={v.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
      )}

      <div className="sm:col-span-2 grid gap-2">
        <span className="text-sm font-semibold">{t('clients.fields.otherLinks')}</span>
        {v.other.map((u, i) => (
          <div key={i} className="grid gap-1">
            <div className="flex gap-2">
              <Input
                value={u}
                onChange={(e) => setOther(i, e.target.value)}
                placeholder={t('clients.fields.otherPlaceholder')}
                inputMode="url"
                autoCapitalize="none"
                aria-label={t('clients.fields.linkN', { n: i + 1 })}
              />
              <Button
                variant="ghost"
                className="shrink-0 !px-0 w-11"
                aria-label={t('clients.fields.removeLink')}
                title={t('clients.fields.removeLink')}
                onClick={() => set('other', v.other.filter((_, j) => j !== i))}
                icon={<X className="size-4" />}
              />
            </div>
            {errors.other?.[i] && <span className="text-xs text-rose-ink">{errors.other[i]}</span>}
          </div>
        ))}
        <div>
          <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={() => set('other', [...v.other, ''])}>
            {t('clients.fields.addLink')}
          </Button>
        </div>
      </div>

      <Field label={t('clients.fields.notes')} className="sm:col-span-2">
        <Textarea
          value={v.notes}
          onChange={(e) => set('notes', e.target.value)}
          className="min-h-20"
          placeholder={t('clients.fields.notesPlaceholder')}
        />
      </Field>
    </div>
  )
}

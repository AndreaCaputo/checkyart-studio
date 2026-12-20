import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ExternalLink, UserPlus } from 'lucide-react'
import { db } from '@/db/db'
import { useT } from '@/i18n'
import { Button } from '@/ui/Button'
import { Combobox } from '@/ui/Combobox'
import { ClientQuickForm } from '@/modules/clients/ClientQuickForm'
import type { StepProps } from './wizardTypes'

/** Step 1: searchable client picker with an inline "+ New Client" form (no modal). */
export function StepClient({ form, update }: StepProps) {
  const { t } = useT()
  const clients = useLiveQuery(() => db.clients.orderBy('createdAt').reverse().toArray(), [])
  const [creating, setCreating] = useState(false)
  const selected = clients?.find((c) => c.id === form.clientId)
  const options = (clients ?? [])
    .filter((c) => !c.archived || c.id === form.clientId)
    .map((c) => ({
      value: c.id,
      label: `${c.name} · ${c.code}`,
      keywords: [c.discord, c.email, c.links?.vgen, c.links?.twitch, c.links?.instagram, ...(c.links?.other ?? [])].filter(Boolean).join(' '),
    }))

  return (
    <section className="card p-5 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-semibold">{t('commissions.step.client')}</h2>
          <p className="text-sm text-ink-soft">{t('commissions.client.hint')}</p>
        </div>
        {!creating && (
          <Button variant="secondary" icon={<UserPlus className="size-4" />} onClick={() => setCreating(true)}>
            {t('commissions.client.new')}
          </Button>
        )}
      </header>

      {creating ? (
        <div className="rounded-2xl border-2 border-soft-purple/50 bg-lavender-light/40 p-4 sm:p-5">
          <ClientQuickForm
            onCancel={() => setCreating(false)}
            onSaved={(c) => {
              setCreating(false)
              update({ clientId: c.id })
            }}
          />
        </div>
      ) : (
        <Combobox
          value={form.clientId || undefined}
          onChange={(v) => (v === '__new' ? setCreating(true) : update({ clientId: v }))}
          options={options}
          pinned={[
            {
              value: '__new',
              label: t('commissions.client.new'),
              render: (
                <span className="flex items-center gap-2 font-semibold text-deep-purple">
                  <UserPlus className="size-4" /> {t('commissions.client.new')}
                </span>
              ),
            },
          ]}
          placeholder={t('commissions.client.placeholder')}
          emptyText={t('commissions.client.empty')}
        />
      )}

      {selected && !creating && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-canvas px-4 py-3 text-sm">
          <span className="font-semibold">{selected.name}</span>
          <span className="font-mono text-xs text-deep-purple">{selected.code}</span>
          {selected.discord && <span className="text-ink-soft">{t('commissions.client.discord', { name: selected.discord })}</span>}
          <a href={`#/clients/${selected.id}`} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-deep-purple hover:underline">
            {t('commissions.client.profile')} <ExternalLink className="size-3.5" />
          </a>
        </div>
      )}
    </section>
  )
}

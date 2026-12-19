import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ExternalLink, UserPlus } from 'lucide-react'
import { db } from '@/db/db'
import { Button } from '@/ui/Button'
import { Combobox } from '@/ui/Combobox'
import { ClientQuickForm } from '@/modules/clients/ClientQuickForm'
import type { StepProps } from './wizardTypes'

/** Step 1: searchable client picker with an inline "+ New Client" form (no modal). */
export function StepClient({ form, update }: StepProps) {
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
          <h2 className="text-xl font-semibold">Client</h2>
          <p className="text-sm text-ink-soft">Cerca per nome, handle, Discord o link. La bozza viene salvata appena scegli il cliente.</p>
        </div>
        {!creating && (
          <Button variant="secondary" icon={<UserPlus className="size-4" />} onClick={() => setCreating(true)}>
            New Client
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
              label: 'New Client',
              render: (
                <span className="flex items-center gap-2 font-semibold text-deep-purple">
                  <UserPlus className="size-4" /> New Client
                </span>
              ),
            },
          ]}
          placeholder="Seleziona o cerca un cliente…"
          emptyText="Nessun cliente trovato: usa New Client."
        />
      )}

      {selected && !creating && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-canvas px-4 py-3 text-sm">
          <span className="font-semibold">{selected.name}</span>
          <span className="font-mono text-xs text-deep-purple">{selected.code}</span>
          {selected.discord && <span className="text-ink-soft">Discord: {selected.discord}</span>}
          <a href={`#/clients/${selected.id}`} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-deep-purple hover:underline">
            Scheda cliente <ExternalLink className="size-3.5" />
          </a>
        </div>
      )}
    </section>
  )
}

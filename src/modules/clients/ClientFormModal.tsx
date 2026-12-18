import { useEffect, useState } from 'react'
import { Modal } from '@/ui/Modal'
import { Button } from '@/ui/Button'
import { Field, Input, Textarea } from '@/ui/Field'
import { useToast } from '@/ui/Toast'
import { clientsRepo } from '@/db/repos'
import type { Client } from '@/db/types'
import {
  PLATFORM_SUGGESTIONS,
  emptyValues,
  toClientData,
  validateClient,
  type ClientErrors,
  type ClientFormValues,
} from './clientLogic'

export function ClientFormModal({
  open,
  client,
  onClose,
  onSaved,
}: {
  open: boolean
  client?: Client
  onClose: () => void
  onSaved: (client: Client) => void
}) {
  const toast = useToast()
  const [v, setV] = useState<ClientFormValues>(emptyValues(client))
  const [errors, setErrors] = useState<ClientErrors>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setV(emptyValues(client))
      setErrors({})
    }
  }, [open, client])

  const set = <K extends keyof ClientFormValues>(k: K, val: ClientFormValues[K]) => setV((p) => ({ ...p, [k]: val }))

  async function save() {
    const errs = validateClient(v)
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const data = toClientData(v)
      let saved: Client
      if (client) {
        await clientsRepo.update(client.id, data)
        saved = { ...client, ...data }
        saved = (await clientsRepo.get(client.id)) ?? saved
      } else {
        saved = await clientsRepo.create(data)
      }
      toast(client ? 'Cliente aggiornato' : `Cliente ${saved.code} creato`, 'success')
      onSaved(saved)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Salvataggio non riuscito', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={client ? `Modifica ${client.code}` : 'New Client'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={save} disabled={busy}>
            {client ? 'Salva modifiche' : 'Crea cliente'}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Username *" error={errors.username} hint="Senza @">
            <Input value={v.username} onChange={(e) => set('username', e.target.value)} autoFocus />
          </Field>
          <Field label="Nome visualizzato *" error={errors.displayName}>
            <Input value={v.displayName} onChange={(e) => set('displayName', e.target.value)} />
          </Field>
        </div>
        <Field label="Piattaforma di origine" hint="Scegli un suggerimento o scrivi liberamente">
          <Input value={v.platform} onChange={(e) => set('platform', e.target.value)} list="client-platforms" />
          <datalist id="client-platforms">
            {PLATFORM_SUGGESTIONS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" error={errors.email}>
            <Input type="email" value={v.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
          <Field label="Discord">
            <Input value={v.discord} onChange={(e) => set('discord', e.target.value)} />
          </Field>
        </div>
        <Field label="Note">
          <Textarea value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Preferenze, tono, scadenze ricorrenti…" />
        </Field>
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  )
}

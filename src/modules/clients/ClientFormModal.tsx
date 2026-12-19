import { useEffect, useState } from 'react'
import { Modal } from '@/ui/Modal'
import { Button } from '@/ui/Button'
import { useToast } from '@/ui/Toast'
import { clientsRepo } from '@/db/repos'
import type { Client } from '@/db/types'
import { emptyValues, hasErrors, toClientData, validateClient, type ClientErrors, type ClientFormValues } from './clientLogic'
import { ClientFields } from './ClientFields'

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
    if (busy) return
    const errs = validateClient(v)
    setErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const data = toClientData(v)
      let saved: Client
      if (client) {
        await clientsRepo.update(client.id, data)
        saved = (await clientsRepo.get(client.id)) ?? { ...client, ...data }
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
      size="lg"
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
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <ClientFields v={v} set={set} errors={errors} showEmail autoFocus />
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  )
}

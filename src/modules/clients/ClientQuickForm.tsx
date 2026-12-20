import { useState } from 'react'
import { Button } from '@/ui/Button'
import { useToast } from '@/ui/Toast'
import { clientsRepo } from '@/db/repos'
import type { Client } from '@/db/types'
import { emptyValues, hasErrors, toClientData, validateClient, type ClientErrors, type ClientFormValues } from './clientLogic'
import { ClientFields } from './ClientFields'
import { useT } from '@/i18n'

/** Inline (non-modal) "New Client" form, meant to be embedded in the New Commission wizard. */
export function ClientQuickForm({
  initialName,
  onSaved,
  onCancel,
}: {
  initialName?: string
  onSaved: (client: Client) => void
  onCancel: () => void
}) {
  const toast = useToast()
  const { t } = useT()
  const [v, setV] = useState<ClientFormValues>(() => emptyValues(undefined, initialName ?? ''))
  const [errors, setErrors] = useState<ClientErrors>({})
  const [busy, setBusy] = useState(false)

  const set = <K extends keyof ClientFormValues>(k: K, val: ClientFormValues[K]) => {
    setV((p) => ({ ...p, [k]: val }))
    if (k in errors) setErrors(({ [k as keyof ClientErrors]: _drop, ...rest }) => rest)
  }

  async function save() {
    if (busy) return
    const errs = validateClient(v)
    setErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const saved = await clientsRepo.create(toClientData(v))
      toast(t('clients.toast.created', { code: saved.code }), 'success')
      onSaved(saved)
    } catch (e) {
      toast(e instanceof Error ? e.message : t('clients.toast.saveFailed'), 'error')
      setBusy(false)
    }
  }

  return (
    <form
      className="rounded-2xl border border-line bg-lavender-light/40 p-4 grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel()
      }}
    >
      <ClientFields v={v} set={set} errors={errors} autoFocus />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          {t('clients.form.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          {t('clients.form.saveClient')}
        </Button>
      </div>
    </form>
  )
}

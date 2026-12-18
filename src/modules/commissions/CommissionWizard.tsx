import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronUp, Trash2 } from 'lucide-react'
import { ordersRepo } from '@/db/repos'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { PageHeader } from '@/ui/PageHeader'
import { useToast } from '@/ui/Toast'
import { validateOrder } from './logic'
import { Recap } from './Recap'
import { StepAssets, StepCategory, StepClient, StepPlatforms, StepReferences } from './steps'
import { useOrderDraft } from './useOrderDraft'

/**
 * "+ New Commission" (and edit). Desktop: ~70% steps / ~30% sticky recap.
 * iPad/phone: recap in a bottom sheet toggled from a summary bar.
 */
export function CommissionWizard() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { form, order, update, flush, saving, orderId } = useOrderDraft(id, params.get('client') ?? undefined)
  const [allowDuplicates, setAllowDuplicates] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (!form) return <p className="text-ink-soft">Caricamento…</p>

  async function save(thenTemplate: boolean) {
    if (!form || validateOrder(form).length) return
    setBusy(true)
    try {
      const savedId = await flush()
      if (!savedId) throw new Error('Commissione non salvata')
      const o = await ordersRepo.get(savedId)
      if (o?.status === 'draft') await ordersRepo.setStatus(savedId, 'pending')
      toast(`Commissione ${o?.code ?? ''} salvata.`)
      navigate(thenTemplate ? `/toolbox/template?order=${savedId}` : `/commissions/${savedId}`)
    } catch (e) {
      toast(`Salvataggio non riuscito: ${(e as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const recap = (
    <Recap
      form={form}
      saving={saving}
      orderCode={order?.code}
      busy={busy}
      onTotalChange={(v) => update({ totalPrice: v })}
      onSave={() => save(false)}
      onSaveAndTemplate={() => save(true)}
    />
  )

  return (
    <>
      <PageHeader
        eyebrow={order ? `Commissions · ${order.code}` : 'Commissions'}
        title={id ? 'Edit Commission' : 'New Commission'}
        description="Ogni modifica viene salvata automaticamente come bozza appena scegli il cliente."
        actions={
          order?.status === 'draft' && (
            <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
              Elimina bozza
            </Button>
          )
        }
      />

      <div className="grid lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] gap-6 items-start">
        <div className="grid gap-5 min-w-0">
          <StepClient form={form} update={update} />
          <StepCategory form={form} update={update} />
          <StepAssets form={form} update={update} allowDuplicates={allowDuplicates} setAllowDuplicates={setAllowDuplicates} />
          <StepPlatforms form={form} update={update} />
          <StepReferences form={form} update={update} orderId={orderId} />
          <div className="lg:hidden h-16" />
        </div>
        <div className="hidden lg:block sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-[var(--radius-card)]">{recap}</div>
      </div>

      {/* Compact recap for iPad / phone */}
      <div className="lg:hidden fixed inset-x-0 bottom-[4.25rem] md:bottom-0 z-20 px-3 pb-3">
        {sheet && (
          <div className="max-h-[70dvh] overflow-y-auto mb-2 rounded-[var(--radius-card)] shadow-2xl">{recap}</div>
        )}
        <button
          type="button"
          onClick={() => setSheet((s) => !s)}
          aria-expanded={sheet}
          className="w-full card flex items-center justify-between gap-3 px-4 h-14 bg-deep-purple text-white border-deep-purple"
        >
          <span className="text-sm font-semibold">
            Recap · {form.items.length} asset · {form.platforms.length} piattaforme
          </span>
          <ChevronUp className={`size-5 transition-transform ${sheet ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminare questa bozza?"
        danger
        confirmLabel="Elimina"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (orderId) await ordersRepo.deleteDraft(orderId)
          toast('Bozza eliminata.')
          navigate('/commissions')
        }}
      >
        <p>La bozza e le sue reference verranno eliminate definitivamente.</p>
      </ConfirmDialog>
    </>
  )
}

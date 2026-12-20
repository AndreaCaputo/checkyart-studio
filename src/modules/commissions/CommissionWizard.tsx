import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronUp, Sparkles, Trash2 } from 'lucide-react'
import { useT } from '@/i18n'
import { ordersRepo } from '@/db/repos'
import { getExportSpecs } from '@/modules/export/platformSpecs'
import { formatEUR, priceOrder } from '@/lib/pricing'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { PageHeader } from '@/ui/PageHeader'
import { Swatch, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { STEPS, platformOptions, stepIndex, validateOrder, type StepKey } from './logic'
import { Recap } from './Recap'
import { Stepper } from './Stepper'
import { StepClient } from './StepClient'
import { StepAssets } from './StepAssets'
import { StepPlatforms } from './StepPlatforms'
import { StepDetails, Terms } from './StepDetails'
import { useOrderDraft } from './useOrderDraft'

/**
 * "New Commission" (and edit): horizontal stepper, one step at a time, recap fixed
 * on the right on desktop and in a bottom sheet on iPad/phone. The step lives in the
 * URL (?step=) and the draft autosaves, so refresh/back never lose anything.
 */
export function CommissionWizard() {
  const { t, tp } = useT()
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { form, order, update, flush, saving, orderId } = useOrderDraft(id, params.get('client') ?? undefined)
  const specs = useLiveQuery(() => getExportSpecs(), [])
  const [busy, setBusy] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const step = STEPS[stepIndex(params.get('step'))].key
  const options = useMemo(() => (form && specs ? platformOptions(form.items, specs) : []), [form, specs])
  const issues = form ? validateOrder(form, specs ? options : undefined) : []

  if (!form) return <p className="text-ink-soft">{t('common.loading')}</p>

  const go = (k: StepKey) => {
    setSheet(false)
    setParams(
      (p) => {
        p.set('step', k)
        return p
      },
      { replace: true },
    )
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const i = stepIndex(step)
  const done = new Set<StepKey>(
    STEPS.filter((s) => {
      if (s.key === 'client') return !!form.clientId
      if (s.key === 'assets') return form.items.length > 0
      if (s.key === 'platforms') return form.items.length > 0 && !issues.some((x) => x.step === 'platforms')
      if (s.key === 'details') return stepIndex(step) > 3
      return false
    }).map((s) => s.key),
  )

  async function save(thenTemplate: boolean) {
    if (!form || issues.length) return
    setBusy(true)
    try {
      const savedId = await flush()
      if (!savedId) throw new Error(t('commissions.wizard.notSaved'))
      const o = await ordersRepo.get(savedId)
      if (o?.status === 'draft') await ordersRepo.setStatus(savedId, 'pending')
      toast(t('commissions.wizard.saved', { code: o?.code ?? '' }))
      navigate(thenTemplate ? `/toolbox/template?order=${savedId}` : `/commissions/${savedId}`)
    } catch (e) {
      toast(t('commissions.wizard.saveFailed', { message: (e as Error).message }), 'error')
    } finally {
      setBusy(false)
    }
  }

  const recap = (
    <Recap
      form={form}
      update={update}
      saving={saving}
      orderCode={order?.code}
      options={options}
      issues={issues}
      busy={busy}
      onGo={go}
      onSave={() => save(false)}
      onSaveAndTemplate={() => save(true)}
    />
  )
  const total = priceOrder(form).total

  return (
    <>
      <PageHeader
        eyebrow={order ? t('commissions.wizard.eyebrowCode', { code: order.code }) : t('commissions.eyebrow')}
        title={id ? t('commissions.wizard.edit') : t('commissions.new')}
        actions={
          order?.status === 'draft' && (
            <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
              {t('commissions.deleteDraft')}
            </Button>
          )
        }
      />

      <div className="grid xl:grid-cols-[minmax(0,1fr)_23rem] 2xl:grid-cols-[minmax(0,1fr)_25rem] gap-6 items-start">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 min-w-0">
          <Stepper current={step} onGo={go} done={done} issues={new Set(issues.map((x) => x.step))} />

          {step === 'client' && <StepClient form={form} update={update} />}
          {step === 'assets' && <StepAssets form={form} update={update} />}
          {step === 'platforms' && <StepPlatforms form={form} update={update} />}
          {step === 'details' && <StepDetails form={form} update={update} orderId={orderId} />}
          {step === 'terms' && (
            <>
              <Terms form={form} update={update} />
              <Review form={form} issues={issues} onGo={go} busy={busy} onSave={() => save(false)} onSaveAndTemplate={() => save(true)} />
            </>
          )}

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="ghost"
              icon={<ArrowLeft className="size-4" />}
              onClick={() =>
                i > 0 ? go(STEPS[i - 1].key) : navigate(order && order.status !== 'draft' ? `/commissions/${order.id}` : '/commissions')
              }
            >
              {i > 0 ? t('common.back') : t('commissions.detail.backToList')}
            </Button>
            {i < STEPS.length - 1 && (
              <Button onClick={() => go(STEPS[i + 1].key)} disabled={step === 'client' && !form.clientId}>
                {STEPS[i + 1].label} <ArrowRight className="size-4 ml-1" />
              </Button>
            )}
          </div>
          <div className="xl:hidden h-16" />
        </div>
        <div className="hidden xl:block sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-[var(--radius-card)]">{recap}</div>
      </div>

      {/* Compact recap for iPad portrait / phone */}
      <div className="xl:hidden fixed inset-x-0 bottom-[4.25rem] md:bottom-0 z-20 px-3 pb-3">
        {sheet && <div className="max-h-[70dvh] overflow-y-auto mb-2 rounded-[var(--radius-card)] shadow-2xl">{recap}</div>}
        <button
          type="button"
          onClick={() => setSheet((s) => !s)}
          aria-expanded={sheet}
          className="w-full card flex items-center justify-between gap-3 px-4 h-14 bg-deep-purple text-on-accent border-deep-purple"
        >
          <span className="text-sm font-semibold">
            {t('commissions.wizard.recapBar', { assets: tp('commissions.assetCount', form.items.length), total: formatEUR(total) })}
          </span>
          <ChevronUp className={`size-5 transition-transform ${sheet ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={t('commissions.deleteDraft.title')}
        danger
        confirmLabel={t('common.delete')}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (orderId) await ordersRepo.deleteDraft(orderId)
          toast(t('commissions.deleteDraft.done'))
          navigate('/commissions')
        }}
      >
        <p>{t('commissions.wizard.draftDeleteBody')}</p>
      </ConfirmDialog>
    </>
  )
}

function Review({
  form,
  issues,
  onGo,
  busy,
  onSave,
  onSaveAndTemplate,
}: {
  form: NonNullable<ReturnType<typeof useOrderDraft>['form']>
  issues: ReturnType<typeof validateOrder>
  onGo: (k: StepKey) => void
  busy: boolean
  onSave: () => void
  onSaveAndTemplate: () => void
}) {
  const { t } = useT()
  return (
    <section className="card p-5 sm:p-6 grid gap-5">
      <div>
        <h2 className="text-xl font-semibold">{t('commissions.step.review')}</h2>
        <p className="text-sm text-ink-soft">{t('commissions.wizard.reviewHint')}</p>
      </div>
      {issues.length ? (
        <ul className="grid gap-2">
          {issues.map((x) => (
            <li key={x.message} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-butter/60 px-4 py-3 text-sm text-butter-ink">
              {x.message}
              <Button size="sm" variant="ghost" onClick={() => onGo(x.step)}>
                {t('commissions.wizard.goTo', { step: STEPS.find((s) => s.key === x.step)?.label ?? '' })}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 rounded-2xl bg-mint/70 px-4 py-3 text-sm text-mint-ink font-semibold">
          <CheckCircle2 className="size-5" /> {t('commissions.wizard.allReady')}
        </p>
      )}
      {(form.palette.length > 0 || form.referenceFileIds.length > 0 || form.notes) && (
        <div className="grid sm:grid-cols-2 gap-4">
          {form.palette.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold mb-2">{t('commissions.paletteLabel')}</h3>
              <ul className="flex flex-wrap gap-2">
                {form.palette.map((c) => (
                  <li key={c.id} className="flex items-center gap-1.5 rounded-full bg-canvas pr-2.5 text-xs">
                    <Swatch hex={c.hex} size="size-6" /> <span className="font-mono">{c.hex}</span> {c.name}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {form.referenceFileIds.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold mb-2">{t('commissions.reference')}</h3>
              <div className="flex flex-wrap gap-2">
                {form.referenceFileIds.map((id) => (
                  <Thumb key={id} fileId={id} className="size-16" fit="cover" />
                ))}
              </div>
            </div>
          )}
          {form.notes && (
            <div className="sm:col-span-2">
              <h3 className="text-sm font-semibold mb-1">{t('common.notes')}</h3>
              <p className="text-sm text-ink-soft whitespace-pre-line">{form.notes}</p>
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="lg" icon={<Sparkles className="size-4" />} disabled={issues.length > 0 || busy} onClick={onSaveAndTemplate}>
          {t('commissions.saveAndTemplate')}
        </Button>
        <Button size="lg" variant="secondary" disabled={issues.length > 0 || busy} onClick={onSave}>
          {t('commissions.saveCommission')}
        </Button>
      </div>
    </section>
  )
}

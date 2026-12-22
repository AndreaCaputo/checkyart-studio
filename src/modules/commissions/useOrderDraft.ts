import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { emptyOrderData, ordersRepo } from '@/db/repos'
import { getPricingRules } from '@/db/settings'
import { priceOrder } from '@/lib/pricing'
import { hasMerch, selectionsFromLegacy, syncSelections } from '@/lib/serviceOptions'
import type { Order, UUID } from '@/db/types'

export type OrderForm = Pick<
  Order,
  | 'clientId'
  | 'items'
  | 'platforms'
  | 'palette'
  | 'referenceFileIds'
  | 'notes'
  | 'deadline'
  | 'rush'
  | 'commercial'
  | 'serviceSelections'
  | 'privacy'
  | 'pricingRules'
  | 'priceOverride'
>

const FIELDS: (keyof OrderForm)[] = [
  'clientId',
  'items',
  'platforms',
  'palette',
  'referenceFileIds',
  'notes',
  'deadline',
  'rush',
  'commercial',
  'serviceSelections',
  'privacy',
  'pricingRules',
  'priceOverride',
]

/** What gets written: the form plus the final total, kept in sync for listings/stats. */
const toRecord = (f: OrderForm) => ({ ...f, totalPrice: f.items.length ? priceOrder(f).total : f.priceOverride })

export function pick(o: Order): OrderForm {
  const f = Object.fromEntries(FIELDS.map((k) => [k, o[k]])) as OrderForm
  // Orders made before 3.0: same total, editable with the new per-service choices.
  return f.serviceSelections ? f : { ...f, serviceSelections: selectionsFromLegacy(o) }
}

/** Apply a patch and keep the per-service choices aligned with the cart. */
export function applyPatch(f: OrderForm, patch: Partial<OrderForm>): OrderForm {
  const next = { ...f, ...patch }
  if (patch.items || patch.serviceSelections) {
    next.serviceSelections = syncSelections(next.items, next.serviceSelections ?? [])
    next.commercial = hasMerch(next.serviceSelections)
  }
  return next
}

/**
 * Wizard state that persists itself: as soon as a client is chosen a `draft`
 * order is created in IndexedDB, and every later change is autosaved (debounced).
 * A refresh never loses the commission being entered.
 */
export function useOrderDraft(orderId: UUID | undefined, initialClientId?: UUID) {
  const navigate = useNavigate()
  const [form, setForm] = useState<OrderForm | null>(null)
  const [order, setOrder] = useState<Order | null>(null)
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const idRef = useRef<UUID | undefined>(orderId)
  const creating = useRef<Promise<Order> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef<OrderForm | null>(form)

  // New order: start from the current pricing rules (they are snapshotted into the order).
  useEffect(() => {
    if (orderId || latest.current) return
    let alive = true
    getPricingRules().then((rules) => {
      if (!alive || latest.current) return
      const f = pick({ ...emptyOrderData(initialClientId ?? '', rules) } as Order)
      latest.current = f
      setForm(f)
      if (f.clientId) void persistRef.current?.()
    })
    return () => {
      alive = false
    }
  }, [orderId, initialClientId])

  // Load existing order.
  useEffect(() => {
    if (!orderId) return
    // Draft just created by this hook (URL switched new → edit): keep in-memory state.
    if (idRef.current === orderId && latest.current) return
    idRef.current = orderId
    ordersRepo.get(orderId).then((o) => {
      if (!o) return
      setOrder(o)
      setForm(pick(o))
      latest.current = pick(o)
    })
  }, [orderId])

  const persist = useCallback(async () => {
    const f = latest.current
    if (!f || !f.clientId) return
    setSaving('saving')
    try {
      if (!idRef.current) {
        creating.current ??= ordersRepo.create({ ...emptyOrderData(f.clientId, f.pricingRules), ...toRecord(f) })
        const created = await creating.current
        idRef.current = created.id
        setOrder(created)
        navigate(`/commissions/${created.id}/edit${window.location.hash.includes('step=') ? '?' + window.location.hash.split('?')[1] : ''}`, { replace: true })
      } else {
        await ordersRepo.update(idRef.current, toRecord(f))
        const o = await ordersRepo.get(idRef.current)
        if (o) setOrder(o)
      }
      setSaving('saved')
    } catch (e) {
      console.error(e)
      setSaving('error')
    }
  }, [navigate])
  const persistRef = useRef(persist)
  persistRef.current = persist

  const update = useCallback(
    (patch: Partial<OrderForm> | ((f: OrderForm) => Partial<OrderForm>)) => {
      setForm((prev) => {
        if (!prev) return prev
        const next = applyPatch(prev, typeof patch === 'function' ? patch(prev) : patch)
        latest.current = next
        return next
      })
      clearTimeout(timer.current)
      timer.current = setTimeout(persist, 350)
    },
    [persist],
  )

  /** Flush pending changes now (before navigating away / final save). */
  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    await persist()
    return idRef.current
  }, [persist])

  // Save on unmount if something is pending.
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current)
        void persist()
      }
    },
    [persist],
  )

  return { form, order, update, flush, saving, orderId: idRef.current }
}

/** Work phases and revisions of a commission. */
import { ORDER_PHASES, type Order, type OrderPhase } from '@/db/types'

export const ORDER_PHASE_LABEL: Record<OrderPhase, string> = { sketch: 'Sketch', color: 'Color', final: 'Final' }

export interface RevisionSummary {
  used: number
  /** Agreed with the client; undefined = never set, so nothing is "extra". */
  included?: number
  left?: number
  extra: number
}

/** The commission's own number wins; else the sum of what its services include. */
export function revisionsIncluded(o: Pick<Order, 'revisionsIncluded' | 'serviceSelections'>): number | undefined {
  if (o.revisionsIncluded !== undefined) return o.revisionsIncluded
  const list = (o.serviceSelections ?? []).flatMap((s) => (s.revisionsIncluded === undefined ? [] : [s.revisionsIncluded]))
  return list.length ? list.reduce((a, b) => a + b, 0) : undefined
}

export function revisionSummary(o: Pick<Order, 'revisions' | 'revisionsIncluded' | 'serviceSelections'>): RevisionSummary {
  const used = o.revisions?.length ?? 0
  const included = revisionsIncluded(o)
  if (included === undefined) return { used, extra: 0 }
  return { used, included, left: Math.max(0, included - used), extra: Math.max(0, used - included) }
}

export const phaseIndex = (p: OrderPhase | undefined) => (p ? ORDER_PHASES.indexOf(p) : -1)

/** Phase to show in lists: only while the work is going on. */
export const visiblePhase = (o: Pick<Order, 'status' | 'phase'>): OrderPhase | undefined =>
  o.status === 'in_progress' || o.status === 'ready_for_review' ? o.phase : undefined

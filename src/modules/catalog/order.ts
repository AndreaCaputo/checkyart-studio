/** Pure ordering helpers for drag & drop lists (no React, no DB). */

/** Move the element at `from` to index `to`; returns a new array. */
export function arrayMove<T>(arr: readonly T[], from: number, to: number): T[] {
  if (from < 0 || from >= arr.length || to < 0 || to >= arr.length || from === to) return [...arr]
  const next = [...arr]
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

/**
 * Apply a new order of a visible subset to the full list, keeping hidden ids
 * (e.g. archived services) in their slots. `full` = all ids in current order,
 * `visibleNewOrder` = the visible ids in their new order.
 *   full [a, X, b, c] + visible [c, a, b] → [c, X, a, b]
 */
export function reorderSubset(full: readonly string[], visibleNewOrder: readonly string[]): string[] {
  const visible = new Set(visibleNewOrder)
  const queue = [...visibleNewOrder]
  const out = full.map((id) => (visible.has(id) ? queue.shift()! : id))
  // Ids not present in `full` (should not happen) go to the end.
  return [...out, ...queue]
}

/**
 * Target index of a dragged row: how many other rows have their centre above the
 * dragged row's current centre. `centers` = original centres of every row.
 */
export function dropIndex(centers: readonly number[], from: number, draggedCenter: number): number {
  let idx = 0
  centers.forEach((c, i) => {
    if (i !== from && c < draggedCenter) idx++
  })
  return idx
}

/** Visual offset of a non-dragged row while row `from` hovers over index `to`. */
export function shiftFor(index: number, from: number, to: number, size: number): number {
  if (index === from) return 0
  if (from < to && index > from && index <= to) return -size
  if (from > to && index >= to && index < from) return size
  return 0
}

/** Toggle an id in a list (append when missing). */
export function toggleId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}

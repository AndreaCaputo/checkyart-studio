/** Pure commission logic (no React, no DB). */
import type { CatalogItem, Category, Order, OrderItem, Platform, Service } from '@/db/types'

import { uuid } from '@/db/records'

export const uid = uuid

/** Build an order item from a catalog design. */
export function itemFromCatalog(c: CatalogItem, extra: Partial<OrderItem> = {}): OrderItem {
  return { id: uid(), catalogItemId: c.id, code: c.code, name: c.name, notes: '', ...extra }
}

/** Codes for free-form items: E01, E02… (custom) or B01… (badges). Renumbers in order. */
export function renumberFreeItems(items: OrderItem[], category: Category): OrderItem[] {
  const prefix = category === 'badge' ? 'B' : 'E'
  let n = 0
  return items.map((it) => {
    if (it.catalogItemId) return it
    n++
    return { ...it, code: `${prefix}${String(n).padStart(2, '0')}` }
  })
}

/** Resize a custom-expression list to `count`, keeping existing rows. */
export function resizeCustomItems(items: OrderItem[], count: number): OrderItem[] {
  const c = Math.max(0, Math.min(200, Math.floor(count) || 0))
  const next = items.slice(0, c)
  while (next.length < c) next.push({ id: uid(), code: '', name: `Emote ${next.length + 1}`, notes: '' })
  return renumberFreeItems(next, 'custom')
}

/** Badge tiers: default labels Level1..n when empty. */
export function defaultTierLabel(index: number): string {
  return `Level${index + 1}`
}

/**
 * Toggle a catalog design in the selection. Unless duplicates are allowed,
 * the same design can't be added twice to one order.
 */
export function toggleCatalogItem(
  items: OrderItem[],
  c: CatalogItem,
  opts: { allowDuplicates?: boolean; category: Category },
): OrderItem[] {
  const existing = items.filter((i) => i.catalogItemId === c.id)
  if (existing.length && !opts.allowDuplicates) return items.filter((i) => i.catalogItemId !== c.id)
  const extra: Partial<OrderItem> =
    opts.category === 'badge' ? { tier: defaultTierLabel(items.length), variant: '' } : {}
  return [...items, itemFromCatalog(c, extra)]
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list
  const next = list.slice()
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

/**
 * Indicative total: service price × quantity when the service has a price,
 * otherwise the sum of catalog item prices. Undefined when nothing is priced.
 */
export function computeTotal(
  items: OrderItem[],
  service: Service | undefined,
  catalogById: Map<string, CatalogItem>,
): number | undefined {
  if (!items.length) return undefined
  if (service?.price !== undefined && service.price !== null) return round2(service.price * items.length)
  let sum = 0
  let any = false
  for (const it of items) {
    const p = it.catalogItemId ? catalogById.get(it.catalogItemId)?.price : undefined
    if (p !== undefined && p !== null) {
      sum += p
      any = true
    }
  }
  return any ? round2(sum) : undefined
}

const round2 = (n: number) => Math.round(n * 100) / 100

export interface ValidationIssue {
  step: number
  message: string
}

export function validateOrder(o: Pick<Order, 'clientId' | 'items' | 'platforms'>): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!o.clientId) issues.push({ step: 1, message: 'Seleziona un cliente.' })
  if (!o.items.length) issues.push({ step: 3, message: 'Aggiungi almeno un asset.' })
  if (o.items.some((i) => !i.name.trim())) issues.push({ step: 3, message: 'Ogni asset deve avere un nome.' })
  if (!o.platforms.length) issues.push({ step: 4, message: 'Seleziona almeno una piattaforma.' })
  return issues
}

export function togglePlatform(list: Platform[], p: Platform): Platform[] {
  return list.includes(p) ? list.filter((x) => x !== p) : [...list, p]
}

/** Normalize user-typed hex: "b9a8ea" / "#B9A8EA" / "#abc" → "#B9A8EA". Returns null if invalid. */
export function normalizeHex(input: string): string | null {
  let h = input.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((c) => c + c).join('')
  return /^[0-9a-f]{6}$/i.test(h) ? `#${h.toUpperCase()}` : null
}

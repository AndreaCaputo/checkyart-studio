/**
 * Ready-made messages for the client. Written in the client's language, which may differ
 * from the UI one, and never containing the artist's internal notes.
 */
import { LICENSE_LABEL, PLATFORM_LABEL, RUSH_LABEL, type Order, type OrderItem, type OrderPhase } from '@/db/types'
import { locale, tIn, type Lang, type Params, type TKey } from '@/i18n'
import { paymentSummary } from './payments'
import { formatEUR } from './pricing'
import { revisionSummary } from './progress'
import { addonText, itemChoicesKey, itemChoicesText } from './serviceOptions'
import { formatDateLong } from './time'

export type MessageKind = 'recap' | 'draft' | 'payment' | 'delivery'
export const MESSAGE_KINDS: MessageKind[] = ['recap', 'draft', 'payment', 'delivery']

type MessageOrder = Pick<
  Order,
  'code' | 'status' | 'items' | 'platforms' | 'deadline' | 'rush' | 'serviceSelections' | 'totalPrice' | 'payments' | 'phase' | 'revisions' | 'revisionsIncluded'
>

/** The message most likely needed now. */
export function suggestedMessage(o: MessageOrder): MessageKind {
  if (o.status === 'draft' || o.status === 'pending') return 'recap'
  if (o.status === 'in_progress' || o.status === 'ready_for_review') return 'draft'
  const s = paymentSummary(o).state
  return s === 'unpaid' || s === 'deposit' ? 'payment' : 'delivery'
}

/** One line per design; the same design with the same tier and choices becomes "×2". */
function itemLines(items: OrderItem[]): string[] {
  const rows = new Map<string, { name: string; choices: string; n: number }>()
  for (const i of items) {
    const name = [i.name || i.code, i.tier, i.variant].filter(Boolean).join(' · ')
    const key = JSON.stringify([i.catalogItemId ?? i.id, name, itemChoicesKey(i)])
    const row = rows.get(key)
    if (row) row.n++
    else rows.set(key, { name, choices: itemChoicesText(i), n: 1 })
  }
  return [...rows.values()].map(({ name, choices, n }) => `• ${name}${n > 1 ? ` ×${n}` : ''}${choices ? ` (${choices})` : ''}`)
}

const DRAFT_KEY: Record<OrderPhase, TKey> = {
  sketch: 'commissions.msg.draftSketch',
  color: 'commissions.msg.draftColor',
  final: 'commissions.msg.draftFinal',
}

export function buildMessage(kind: MessageKind, o: MessageOrder, clientName: string, lang: Lang): string {
  const m = (key: TKey, p?: Params) => tIn(lang, key, p)
  const eur = (n: number) => formatEUR(n, locale(lang))
  const pay = paymentSummary(o)
  const owes = pay.state === 'unpaid' || pay.state === 'deposit'
  const rev = revisionSummary(o)
  const hi = m('commissions.msg.hi', { name: clientName })
  const code = o.code
  const balance = [
    pay.paid > 0 && m('commissions.msg.received', { amount: eur(pay.paid) }),
    pay.paid > 0 && owes && m('commissions.msg.due', { amount: eur(pay.due) }),
  ]
  const blocks: (string | false | (string | false | undefined)[])[] = []

  if (kind === 'recap') {
    const sel = o.serviceSelections ?? []
    const extras = sel.flatMap((s) => [...s.addons.map(addonText), ...s.packages.map((p) => p.name)])
    const licenses = [...new Set(sel.map((s) => LICENSE_LABEL[s.license.key]))]
    blocks.push(m('commissions.msg.recap', { code }), itemLines(o.items), [
      extras.length > 0 && m('commissions.msg.extras', { list: extras.join(', ') }),
      licenses.length > 0 && m('commissions.msg.license', { list: licenses.join(', ') }),
      o.platforms.length > 0 && m('commissions.msg.platforms', { list: o.platforms.map((p) => PLATFORM_LABEL[p]).join(', ') }),
      !!o.deadline && m('commissions.msg.deadline', { date: formatDateLong(o.deadline.date, locale(lang)) }),
      o.rush !== 'standard' && m('commissions.msg.rush', { level: RUSH_LABEL[o.rush] }),
      rev.included !== undefined && m('commissions.msg.revisions', { n: rev.included }),
    ])
    blocks.push([m('commissions.msg.total', { amount: eur(pay.total) }), ...balance], m('commissions.msg.recapEnd'))
  } else if (kind === 'draft') {
    blocks.push(m(DRAFT_KEY[o.phase ?? 'sketch'], { code }), m('commissions.msg.draftAsk'))
    // None included from the start: nothing has "run out", so nothing to say.
    if (rev.included) blocks.push(rev.left ? m('commissions.msg.revisionsLeft', { left: rev.left, n: rev.included }) : m('commissions.msg.revisionsOver'))
  } else if (kind === 'payment') {
    blocks.push(
      pay.state === 'paid' ? m('commissions.msg.paymentDone', { code }) : m('commissions.msg.payment', { code }),
      [m('commissions.msg.total', { amount: eur(pay.total) }), ...balance],
    )
  } else {
    blocks.push(m('commissions.msg.delivery', { code }), itemLines(o.items), owes && m('commissions.msg.due', { amount: eur(pay.due) }), m('commissions.msg.deliveryEnd'))
  }
  return [hi, ...blocks.map((b) => (Array.isArray(b) ? b.filter(Boolean).join('\n') : b))].filter(Boolean).join('\n\n')
}

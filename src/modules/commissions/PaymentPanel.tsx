import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2 } from 'lucide-react'
import { ordersRepo } from '@/db/repos'
import { defaultArtistProfile, getArtistProfile } from '@/db/settings'
import type { Order } from '@/db/types'
import { useT, type TKey } from '@/i18n'
import { parseAmount, paymentSummary, type PaymentState } from '@/lib/payments'
import { formatEUR } from '@/lib/pricing'
import { dateIn, formatDateLong } from '@/lib/time'
import { finishedAt } from '@/modules/dashboard/stats'
import { Button } from '@/ui/Button'
import { Field, Input } from '@/ui/Field'
import { Tag } from '@/ui/misc'
import { useToast } from '@/ui/Toast'

const STATE: Record<PaymentState, { label: TKey; tone: 'rose' | 'butter' | 'mint' | 'plain' }> = {
  untracked: { label: 'commissions.pay.untracked', tone: 'plain' },
  none: { label: 'commissions.pay.none', tone: 'plain' },
  unpaid: { label: 'commissions.pay.unpaid', tone: 'rose' },
  deposit: { label: 'commissions.pay.deposit', tone: 'butter' },
  paid: { label: 'commissions.pay.paid', tone: 'mint' },
}

export function PaymentTag({ order }: { order: Order }) {
  const { t } = useT()
  const s = STATE[paymentSummary(order).state]
  return <Tag tone={s.tone}><span className="whitespace-nowrap">{t(s.label)}</span></Tag>
}

export function PaymentPanel({ order }: { order: Order }) {
  const { t, locale } = useT()
  const toast = useToast()
  const profile = useLiveQuery(() => getArtistProfile(), []) ?? defaultArtistProfile()
  const today = dateIn(profile.timezone)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState('')
  const [note, setNote] = useState('')
  const s = paymentSummary(order)
  const plain = (n: number) => n.toFixed(2).replace('.', locale === 'it-IT' ? ',' : '.')
  const half = Math.round(s.total * 50) / 100

  async function add() {
    const value = parseAmount(amount)
    if (value === undefined) return toast(t('commissions.pay.badAmount'), 'error')
    await ordersRepo.addPayment(order.id, { amount: value, date: date || today, note: note.trim() })
    setAmount('')
    setNote('')
    setDate('')
    toast(t('commissions.pay.added', { amount: formatEUR(value) }))
  }

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold">{t('commissions.pay.title')}</h2>
        <PaymentTag order={order} />
      </div>

      {s.state === 'untracked' ? (
        <div className="grid gap-3">
          <p className="text-sm text-ink-soft">{t('commissions.pay.untrackedHint')}</p>
          <div className="flex flex-wrap gap-2">
            {s.total > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void ordersRepo.addPayment(order.id, { amount: s.total, date: dateIn(profile.timezone, new Date(finishedAt(order) ?? order.updatedAt)), note: '' })}
              >
                {t('commissions.pay.wasPaid')}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => void ordersRepo.trackPayments(order.id)}>
              {t('commissions.pay.track')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4">
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-sm [&_dt]:text-ink-soft [&_dd]:text-right [&_dd]:tabular-nums">
            <dt>{t('commissions.pay.received')}</dt>
            <dd>{formatEUR(s.paid)}</dd>
            <dt className="font-semibold">{t('commissions.pay.due')}</dt>
            <dd className="font-semibold">{formatEUR(s.due)}</dd>
            {s.excess > 0 && (
              <>
                <dt>{t('commissions.pay.excess')}</dt>
                <dd className="text-butter-ink font-semibold">{formatEUR(s.excess)}</dd>
              </>
            )}
          </dl>

          {!!order.payments?.length && (
            <ul className="grid gap-1.5">
              {order.payments.map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-xl bg-canvas pl-3 pr-1 py-1 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold tabular-nums">{formatEUR(p.amount)}</span>
                    <span className="block text-xs text-ink-soft break-words">{[formatDateLong(p.date, locale), p.note].filter(Boolean).join(' · ')}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={t('commissions.pay.removeAria', { amount: formatEUR(p.amount) })}
                    onClick={() => void ordersRepo.removePayment(order.id, p.id)}
                    className="grid place-items-center size-10 shrink-0 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {s.due > 0 && (
            <form
              className="grid gap-3 border-t border-line pt-4"
              onSubmit={(e) => {
                e.preventDefault()
                void add()
              }}
            >
              <div className="flex flex-wrap gap-2">
                {s.paid === 0 && half > 0 && (
                  <Button size="sm" variant="secondary" onClick={() => setAmount(plain(half))}>
                    {t('commissions.pay.half', { amount: formatEUR(half) })}
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => setAmount(plain(s.due))}>
                  {t('commissions.pay.all', { amount: formatEUR(s.due) })}
                </Button>
              </div>
              <div className="grid gap-3">
                <Field label={t('commissions.pay.amount')}>
                  <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={plain(0)} />
                </Field>
                <Field label={t('commissions.pay.date')}>
                  <Input type="date" value={date || today} onChange={(e) => setDate(e.target.value)} />
                </Field>
              </div>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('commissions.pay.note')} aria-label={t('commissions.pay.note')} />
              <Button type="submit" icon={<Plus className="size-4" />} disabled={!amount.trim()}>
                {t('commissions.pay.add')}
              </Button>
            </form>
          )}
        </div>
      )}
    </section>
  )
}

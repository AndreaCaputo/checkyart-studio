import { useState } from 'react'
import { Check, Minus, Plus, Trash2 } from 'lucide-react'
import { ordersRepo } from '@/db/repos'
import { ORDER_PHASES, type Order } from '@/db/types'
import { useT } from '@/i18n'
import { formatDate } from '@/lib/download'
import { ORDER_PHASE_LABEL, phaseIndex, revisionSummary } from '@/lib/progress'
import { Button } from '@/ui/Button'
import { Input } from '@/ui/Field'
import { Tag } from '@/ui/misc'

/** Where the artwork is, and how many rounds of changes have been used. */
export function ProgressPanel({ order }: { order: Order }) {
  const { t, tp } = useT()
  const [note, setNote] = useState('')
  const at = phaseIndex(order.phase)
  const rev = revisionSummary(order)
  const revisions = order.revisions ?? []
  const round = 'grid place-items-center size-10 rounded-full bg-lavender-light text-deep-purple hover:bg-lavender disabled:opacity-40'

  return (
    <section className="card p-5 grid gap-5">
      <div>
        <h2 className="text-lg font-semibold mb-4">{t('commissions.progress.title')}</h2>
        <div role="group" aria-label={t('commissions.progress.phase')} className="grid grid-cols-3 gap-2">
          {ORDER_PHASES.map((p, i) => (
            <button
              key={p}
              type="button"
              aria-pressed={i === at}
              // The current phase tapped again goes back to "not started".
              onClick={() => void ordersRepo.setPhase(order.id, i === at ? undefined : p)}
              className={`min-h-11 rounded-xl border px-2 text-sm font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                i === at
                  ? 'bg-deep-purple text-on-accent border-deep-purple'
                  : i < at
                    ? 'bg-mint text-mint-ink border-mint'
                    : 'bg-surface text-ink-soft border-line hover:border-soft-purple'
              }`}
            >
              {i < at && <Check className="size-3.5 shrink-0" aria-hidden />}
              {ORDER_PHASE_LABEL[p]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t('commissions.progress.revisions')}</h3>
          {rev.extra > 0 ? (
            <Tag tone="rose">{tp('commissions.progress.extra', rev.extra)}</Tag>
          ) : (
            <span className="text-sm text-ink-soft tabular-nums">
              {rev.included === undefined ? tp('commissions.progress.used', rev.used) : t('commissions.progress.usedOf', { used: rev.used, n: rev.included })}
            </span>
          )}
        </div>
        {rev.extra > 0 && <p className="text-xs text-rose-ink">{t('commissions.progress.extraHint', { n: rev.included ?? 0 })}</p>}
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-ink-soft">{t('commissions.progress.included')}</span>
          <span className="inline-flex items-center gap-2">
            <button type="button" className={round} disabled={!rev.included} aria-label={t('commissions.progress.fewer')} onClick={() => void ordersRepo.setRevisionsIncluded(order.id, (rev.included ?? 1) - 1)}>
              <Minus className="size-4" />
            </button>
            <strong className="min-w-6 text-center tabular-nums">{rev.included ?? '—'}</strong>
            <button type="button" className={round} aria-label={t('commissions.progress.more')} onClick={() => void ordersRepo.setRevisionsIncluded(order.id, (rev.included ?? 0) + 1)}>
              <Plus className="size-4" />
            </button>
          </span>
        </div>
        {revisions.length > 0 && (
          <ol className="grid gap-1.5">
            {revisions.map((r, i) => (
              <li key={r.id} className="flex items-center gap-2 rounded-xl bg-canvas pl-3 pr-1 py-1 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {t('commissions.progress.revisionN', { n: i + 1 })}
                    {r.phase && <span className="font-normal text-ink-soft"> · {ORDER_PHASE_LABEL[r.phase]}</span>}
                  </span>
                  <span className="block text-xs text-ink-soft break-words">{[formatDate(r.at), r.note].filter(Boolean).join(' · ')}</span>
                </span>
                <button
                  type="button"
                  aria-label={t('commissions.progress.removeAria', { n: i + 1 })}
                  onClick={() => void ordersRepo.removeRevision(order.id, r.id)}
                  className="grid place-items-center size-10 shrink-0 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ol>
        )}
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void ordersRepo.addRevision(order.id, note)
            setNote('')
          }}
        >
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('commissions.progress.note')} aria-label={t('commissions.progress.note')} />
          <Button type="submit" variant="secondary" icon={<Plus className="size-4" />}>
            {t('commissions.progress.add')}
          </Button>
        </form>
      </div>
    </section>
  )
}

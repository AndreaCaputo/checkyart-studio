import { Check } from 'lucide-react'
import { useT } from '@/i18n'
import { STEPS, type StepKey } from './logic'

/**
 * Horizontal stepper. Every step stays reachable (the draft is autosaved, so going
 * back and forth never loses data); steps with problems get a dot.
 */
export function Stepper({
  current,
  onGo,
  done,
  issues,
}: {
  current: StepKey
  onGo: (k: StepKey) => void
  done: Set<StepKey>
  issues: Set<StepKey>
}) {
  const { t } = useT()
  const ci = STEPS.findIndex((s) => s.key === current)
  return (
    <nav aria-label={t('commissions.stepper.aria')} className="@container card px-2 py-2 sm:px-3">
      <ol className="flex items-stretch gap-1">
        {STEPS.map((s, i) => {
          const active = s.key === current
          const complete = done.has(s.key) && !active
          return (
            <li key={s.key} className="flex-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => onGo(s.key)}
                aria-current={active ? 'step' : undefined}
                className={`group w-full flex items-center gap-2.5 rounded-2xl px-3 py-2 min-h-12 text-left transition-colors ${
                  active ? 'bg-deep-purple text-on-accent shadow-md' : 'hover:bg-lavender-light'
                }`}
              >
                <span
                  className={`relative grid place-items-center size-8 shrink-0 rounded-full text-sm font-bold tabular-nums ${
                    active ? 'bg-surface text-deep-purple' : complete ? 'bg-mint text-mint-ink' : i < ci ? 'bg-lavender text-deep-purple' : 'bg-canvas text-ink-soft'
                  }`}
                >
                  {complete ? <Check className="size-4" /> : i + 1}
                  {issues.has(s.key) && !active && (
                    <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-rose-ink ring-2 ring-surface" aria-label={t('commissions.toComplete')} />
                  )}
                </span>
                <span className={`text-sm font-semibold whitespace-nowrap ${active ? '' : 'text-ink hidden @[52rem]:inline'}`}>{s.label}</span>
              </button>
              {i < STEPS.length - 1 && <span aria-hidden className="hidden md:block w-3 h-px bg-line shrink-0" />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

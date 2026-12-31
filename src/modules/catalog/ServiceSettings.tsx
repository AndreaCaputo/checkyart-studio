/** Right column of the service editor: folder, status, slots, timer. Names sit inside the boxes. */
import { useEffect, useState, type ReactNode, type SelectHTMLAttributes } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useT } from '@/i18n'
import { SERVICE_STATUS_LABEL, SLOT_MODES, type ServiceCategory, type ServiceStatus, type ServiceTimer, type SlotMode } from '@/db/types'
import { effectiveStatus, localTimeIn, type ServiceQueue } from '@/lib/queue'
import { formatLocalTime } from '@/lib/time'
import { Input } from '@/ui/Field'
import { parseSlots } from './naming'
import { STATUS_TONE } from './parts'

const STATUSES: ServiceStatus[] = ['open', 'waitlist', 'closed', 'draft', 'archived']

export interface SettingsValue {
  categoryId: string
  status: ServiceStatus
  slots: string
  slotMode: SlotMode
  whenFull: 'waitlist' | 'closed'
  timer?: ServiceTimer
}

/** "Status: Open" in one box. */
function BoxSelect({ label, children, ...rest }: { label: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="flex h-11 min-w-0 items-center rounded-xl border border-line bg-surface pl-3 text-sm focus-within:border-deep-purple focus-within:ring-2 focus-within:ring-lavender">
      <span className="shrink-0 text-ink-soft">{label}:</span>
      <select className="h-full min-w-0 flex-1 cursor-pointer rounded-xl bg-surface px-1.5 font-semibold text-ink outline-none" {...rest}>
        {children}
      </select>
    </label>
  )
}

/** Button that only opens and closes its panel, with what is set written next to it. */
function PanelRow({ name, set, open, onToggle, children }: { name: string; set: boolean; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border pl-4 pr-3 text-sm font-semibold transition-colors ${
          set ? 'border-deep-purple bg-deep-purple text-on-accent' : 'border-line bg-surface text-deep-purple hover:border-soft-purple'
        }`}
      >
        {name}
        <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <span className="min-w-0 text-sm text-ink-soft">{children}</span>
    </div>
  )
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="grid size-11 place-items-center rounded-xl text-deep-purple hover:bg-lavender-light disabled:opacity-40">
      {children}
    </button>
  )
}

function ClearButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 justify-self-start rounded-full px-3 text-sm font-semibold text-deep-purple hover:bg-lavender-light">
      {children}
    </button>
  )
}

/** Day with its time below. The value is always complete ("YYYY-MM-DDTHH:mm") or missing. */
function DayAndTime({ label, value, defaultTime, onChange }: { label: string; value?: string; defaultTime: string; onChange: (v?: string) => void }) {
  const { t } = useT()
  const [day = '', time = ''] = (value ?? '').split('T')
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <span className="text-sm font-semibold text-ink">{label}</span>
      <Input
        type="date"
        max="9999-12-31"
        aria-label={`${label}: ${t('catalog.svc.timerDay')}`}
        value={day}
        onChange={(e) => onChange(e.target.value ? `${e.target.value}T${time || defaultTime}` : undefined)}
      />
      <Input
        type="time"
        aria-label={`${label}: ${t('catalog.svc.timerTime')}`}
        value={time}
        disabled={!day}
        onChange={(e) => e.target.value && onChange(`${day}T${e.target.value.slice(0, 5)}`)}
      />
    </div>
  )
}

const ErrorText = ({ children }: { children?: string }) =>
  children ? (
    <p role="alert" className="text-xs text-rose-ink">
      {children}
    </p>
  ) : null

export function ServiceSettings({
  value: v,
  onChange,
  categories,
  queue,
  now,
  tz,
  errors,
}: {
  value: SettingsValue
  onChange: (p: Partial<SettingsValue>) => void
  categories: ServiceCategory[]
  /** Missing for a service not saved yet. */
  queue?: ServiceQueue
  now: Date
  tz: string
  errors: Record<string, string>
}) {
  const { t, tp } = useT()
  const total = parseSlots(v.slots)
  const slotsOn = v.slots !== ''
  const timer: ServiceTimer = v.timer ?? { tz, startStatus: 'open', endStatus: 'closed' }
  const timerOn = !!(timer.start || timer.end)
  // A service waiting for its start is stored as closed: say why.
  const waiting = v.status === 'closed' && timer.start && timer.start > localTimeIn(timer.tz, now) ? timer.start : undefined
  // Opening and closing a panel never changes what is written in it.
  const [open, setOpen] = useState({ slots: false, timer: false })
  const toggle = (k: 'slots' | 'timer') => setOpen((o) => ({ ...o, [k]: !o[k] }))
  useEffect(() => {
    if (errors.slots || errors.timer) setOpen((o) => ({ slots: o.slots || !!errors.slots, timer: o.timer || !!errors.timer }))
  }, [errors])
  const left = total && (queue?.free ?? total)
  const auto = effectiveStatus(v, queue, now)
  const setTimer = (p: Partial<ServiceTimer>) => onChange({ timer: { ...timer, ...p } })
  return (
    <aside aria-label={t('catalog.svc.settings')} className="grid gap-3 rounded-3xl border border-soft-purple/50 bg-lavender-light/60 p-4 @2xl:sticky @2xl:top-20 @2xl:max-h-[calc(100dvh-12rem)] @2xl:overflow-y-auto @4xl:p-5">
      <BoxSelect label="Folder" value={v.categoryId} onChange={(e) => onChange({ categoryId: e.target.value })}>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.archived ? ` (${t('catalog.services.categoryArchived')})` : ''}
          </option>
        ))}
      </BoxSelect>
      <ErrorText>{errors.category}</ErrorText>
      <BoxSelect label="Status" value={v.status} onChange={(e) => onChange({ status: e.target.value as ServiceStatus })}>
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {SERVICE_STATUS_LABEL[s]}
          </option>
        ))}
      </BoxSelect>
      {auto.auto && (
        <p className="text-xs text-ink-soft">
          {t('catalog.svc.now')}{' '}
          <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_TONE[auto.status]}`}>{SERVICE_STATUS_LABEL[auto.status]}</span>{' '}
          {t(auto.reason === 'timer' ? 'catalog.svc.timerNote' : 'catalog.svc.autoNote')}
        </p>
      )}

      {waiting && (
        <p className="text-xs text-ink-soft">{t('catalog.svc.closedUntil', { when: formatLocalTime(waiting), status: SERVICE_STATUS_LABEL[timer.startStatus] })}</p>
      )}

      <PanelRow name="Slots" set={slotsOn} open={open.slots} onToggle={() => toggle('slots')}>
        {!slotsOn ? (
          t('catalog.editor.unlimited')
        ) : total && left !== undefined ? (
          <>
            <strong className="font-semibold text-ink">{tp('catalog.svc.slotsLeft', left)}</strong> {t('catalog.svc.slotsOf', { n: total })}
          </>
        ) : (
          '—'
        )}
      </PanelRow>
      {open.slots && (
        <div className="grid gap-2 rounded-2xl bg-surface/70 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <label htmlFor="service-slots" className="text-ink-soft">
              {t('catalog.svc.slotsTotal')}
            </label>
            <div className="flex items-center rounded-xl border border-line bg-surface focus-within:border-deep-purple focus-within:ring-2 focus-within:ring-lavender">
              <StepButton label={t('catalog.svc.slotsLess')} disabled={!((total ?? 0) > 1)} onClick={() => onChange({ slots: String(total! - 1) })}>
                <ChevronDown className="size-4" />
              </StepButton>
              {/* type="number": the arrow keys work too. Its own tiny arrows are hidden, they do not exist on iPad. */}
              <input
                id="service-slots"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={v.slots}
                placeholder="—"
                onChange={(e) => onChange({ slots: e.target.value })}
                className="h-11 w-12 bg-transparent text-center font-semibold tabular-nums text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <StepButton label={t('catalog.svc.slotsMore')} onClick={() => onChange({ slots: String((total || 0) + 1) })}>
                <ChevronUp className="size-4" />
              </StepButton>
            </div>
          </div>
          <ErrorText>{errors.slots}</ErrorText>
          <label className="grid gap-1 text-xs text-ink-soft">
            {t('catalog.svc.slotMode')}
            <select className={selectClass} value={v.slotMode} onChange={(e) => onChange({ slotMode: e.target.value as SlotMode })}>
              {SLOT_MODES.map((m) => (
                <option key={m} value={m}>
                  {t(`catalog.svc.slotMode.${m}`)}
                </option>
              ))}
            </select>
            <span>{t(`catalog.svc.slotModeHint.${v.slotMode}`)}</span>
          </label>
          <label className="grid gap-1 text-xs text-ink-soft">
            {t('catalog.svc.whenFull')}
            <select className={selectClass} value={v.whenFull} onChange={(e) => onChange({ whenFull: e.target.value as 'waitlist' | 'closed' })}>
              <option value="waitlist">{SERVICE_STATUS_LABEL.waitlist}</option>
              <option value="closed">{SERVICE_STATUS_LABEL.closed}</option>
            </select>
          </label>
          {slotsOn && <ClearButton onClick={() => onChange({ slots: '' })}>{t('catalog.svc.slotsClear')}</ClearButton>}
        </div>
      )}

      <PanelRow name="Timer" set={timerOn} open={open.timer} onToggle={() => toggle('timer')}>
        {timerOn ? (
          <span className="grid text-xs">
            {timer.start && <span>{t('catalog.svc.timerFrom', { status: SERVICE_STATUS_LABEL[timer.startStatus], when: formatLocalTime(timer.start) })}</span>}
            {timer.end && <span>{t('catalog.svc.timerFrom', { status: SERVICE_STATUS_LABEL[timer.endStatus], when: formatLocalTime(timer.end) })}</span>}
          </span>
        ) : (
          t('catalog.svc.timerOff')
        )}
      </PanelRow>
      {open.timer && (
        <div className="grid gap-4 rounded-2xl bg-surface/70 p-2.5">
          <div className="grid gap-1.5">
            <DayAndTime label={t('catalog.svc.timerStart')} value={timer.start} defaultTime="00:00" onChange={(start) => setTimer({ start })} />
            <BoxSelect label="Status" value={timer.startStatus} onChange={(e) => setTimer({ startStatus: e.target.value as 'open' | 'waitlist' })}>
              <option value="open">{SERVICE_STATUS_LABEL.open}</option>
              <option value="waitlist">{SERVICE_STATUS_LABEL.waitlist}</option>
            </BoxSelect>
          </div>
          <div className="grid gap-1.5">
            <DayAndTime label={t('catalog.svc.timerEnd')} value={timer.end} defaultTime="23:59" onChange={(end) => setTimer({ end })} />
            <BoxSelect label="Status" value={timer.endStatus} onChange={(e) => setTimer({ endStatus: e.target.value as 'waitlist' | 'closed' })}>
              <option value="closed">{SERVICE_STATUS_LABEL.closed}</option>
              <option value="waitlist">{SERVICE_STATUS_LABEL.waitlist}</option>
            </BoxSelect>
          </div>
          <ErrorText>{errors.timer}</ErrorText>
          <p className="text-xs text-ink-soft">
            {v.status === 'draft' || v.status === 'archived' ? t('catalog.svc.timerDraft', { status: SERVICE_STATUS_LABEL[v.status] }) : t('catalog.svc.timerHint', { tz: timer.tz })}
          </p>
          {timerOn && <ClearButton onClick={() => onChange({ timer: undefined })}>{t('catalog.svc.timerClear')}</ClearButton>}
        </div>
      )}
    </aside>
  )
}

const selectClass =
  'h-11 w-full min-w-0 rounded-xl border border-line bg-surface px-2 text-sm text-ink outline-none focus:border-deep-purple focus:ring-2 focus:ring-lavender'

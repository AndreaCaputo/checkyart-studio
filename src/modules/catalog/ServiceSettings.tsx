/** Right column of the service editor: folder, status, slots, timer. Names sit inside the boxes. */
import type { ReactNode, SelectHTMLAttributes } from 'react'
import { useT } from '@/i18n'
import { SERVICE_STATUS_LABEL, SLOT_MODES, type ServiceCategory, type ServiceStatus, type ServiceTimer, type SlotMode } from '@/db/types'
import { effectiveStatus, type ServiceQueue } from '@/lib/queue'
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

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors ${
        on ? 'border-deep-purple bg-deep-purple text-on-accent' : 'border-line bg-surface text-deep-purple hover:border-soft-purple'
      }`}
    >
      {children}
    </button>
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
  const left = total && (queue?.free ?? total)
  const auto = effectiveStatus(v, queue, now)
  const setTimer = (p: Partial<ServiceTimer>) => onChange({ timer: { ...v.timer!, ...p } })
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

      <div className="flex flex-wrap items-center gap-2">
        <Pill on={slotsOn} onClick={() => onChange({ slots: slotsOn ? '' : '1' })}>
          Slots
        </Pill>
        <span className="text-sm text-ink-soft">
          {!slotsOn ? t('catalog.editor.unlimited') : left !== undefined && !Number.isNaN(left) ? <strong className="font-semibold text-ink">{tp('catalog.svc.slotsLeft', left)}</strong> : '—'}
        </span>
      </div>
      {slotsOn && (
        <div className="grid gap-2 rounded-2xl bg-surface/70 p-2.5">
          <label className="flex items-center gap-2 text-sm">
            <span className="flex-1 text-ink-soft">{t('catalog.svc.slotsTotal')}</span>
            {/* Emptied while typing: a space keeps the section open, and saving asks for a number. */}
            <Input inputMode="numeric" className="!w-20 text-right" value={v.slots.trim()} onChange={(e) => onChange({ slots: e.target.value || ' ' })} />
          </label>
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
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Pill on={!!v.timer} onClick={() => onChange({ timer: v.timer ? undefined : { tz, startStatus: 'open', endStatus: 'closed' } })}>
          Timer
        </Pill>
        {!v.timer && <span className="text-sm text-ink-soft">{t('catalog.svc.timerOff')}</span>}
      </div>
      {v.timer && (
        <div className="grid gap-3 rounded-2xl bg-surface/70 p-2.5">
          <div className="grid gap-1.5">
            <label className="grid gap-1 text-xs font-semibold text-ink-soft">
              {t('catalog.svc.timerStart')}
              <Input type="datetime-local" className="font-normal" value={v.timer.start ?? ''} onChange={(e) => setTimer({ start: e.target.value || undefined })} />
            </label>
            <BoxSelect label="Status" value={v.timer.startStatus} onChange={(e) => setTimer({ startStatus: e.target.value as 'open' | 'waitlist' })}>
              <option value="open">{SERVICE_STATUS_LABEL.open}</option>
              <option value="waitlist">{SERVICE_STATUS_LABEL.waitlist}</option>
            </BoxSelect>
          </div>
          <div className="grid gap-1.5">
            <label className="grid gap-1 text-xs font-semibold text-ink-soft">
              {t('catalog.svc.timerEnd')}
              <Input type="datetime-local" className="font-normal" value={v.timer.end ?? ''} onChange={(e) => setTimer({ end: e.target.value || undefined })} />
            </label>
            <BoxSelect label="Status" value={v.timer.endStatus} onChange={(e) => setTimer({ endStatus: e.target.value as 'waitlist' | 'closed' })}>
              <option value="closed">{SERVICE_STATUS_LABEL.closed}</option>
              <option value="waitlist">{SERVICE_STATUS_LABEL.waitlist}</option>
            </BoxSelect>
          </div>
          <ErrorText>{errors.timer}</ErrorText>
          <p className="text-xs text-ink-soft">
            {v.status === 'draft' || v.status === 'archived' ? t('catalog.svc.timerDraft', { status: SERVICE_STATUS_LABEL[v.status] }) : t('catalog.svc.timerHint', { tz: v.timer.tz })}
          </p>
        </div>
      )}
    </aside>
  )
}

const selectClass =
  'h-11 w-full min-w-0 rounded-xl border border-line bg-surface px-2 text-sm text-ink outline-none focus:border-deep-purple focus:ring-2 focus:ring-lavender'

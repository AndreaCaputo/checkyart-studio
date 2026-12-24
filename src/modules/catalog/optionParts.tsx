/** Shared pieces of the visual option editors: asset icons, numeric inputs, cards. */
import { useEffect, useState, type ReactNode } from 'react'
import { Check, Copy, Layers, Plus, Trash2 } from 'lucide-react'
import { useT } from '@/i18n'
import { Input } from '@/ui/Field'
import { Thumb } from '@/ui/misc'
import { parsePrice } from './naming'
import { BlobThumb } from './PendingAssets'

/** A design of the service as the option editors see it (`id` = list key until it is saved). */
export interface OptionAsset {
  id: string
  code?: string
  name: string
  fileId?: string
  file?: File
}

export function AssetIcon({ asset, className = 'size-12' }: { asset: OptionAsset | undefined; className?: string }) {
  return asset?.file ? <BlobThumb file={asset.file} className={className} /> : <Thumb fileId={asset?.fileId} alt={asset?.name} className={className} />
}

/** null = everything, 'service' = options not tied to a design, else a design id. */
export type RailValue = null | 'service' | string

/** Row of design icons: pick one to see and add only its options. */
export function AssetRail({
  assets,
  value,
  onChange,
  countOf,
  serviceLabel,
}: {
  assets: OptionAsset[]
  value: RailValue
  onChange: (v: RailValue) => void
  countOf: (v: 'service' | string) => number
  serviceLabel: string
}) {
  const { t } = useT()
  const cell = (on: boolean) =>
    `relative grid w-20 shrink-0 justify-items-center gap-1 rounded-2xl border-2 p-1.5 text-center transition-colors ${
      on ? 'border-deep-purple bg-lavender-light' : 'border-transparent hover:border-soft-purple'
    }`
  const badge = (n: number) =>
    n > 0 && (
      <span className="absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-deep-purple px-1 text-[11px] font-bold text-on-accent">{n}</span>
    )
  return (
    <div className="flex gap-1.5 overflow-x-auto rounded-2xl bg-canvas p-2" role="group" aria-label={t('catalog.svc.railAria')}>
      <button type="button" aria-pressed={value === 'service'} onClick={() => onChange(value === 'service' ? null : 'service')} className={cell(value === 'service')}>
        <span className="grid size-14 place-items-center rounded-xl bg-lavender text-deep-purple">
          <Layers className="size-6" />
        </span>
        <span className="text-[11px] font-semibold leading-tight">{serviceLabel}</span>
        {badge(countOf('service'))}
      </button>
      {assets.map((a) => (
        <button key={a.id} type="button" title={a.name} aria-pressed={value === a.id} onClick={() => onChange(value === a.id ? null : a.id)} className={cell(value === a.id)}>
          <AssetIcon asset={a} className="size-14" />
          <span className="w-full truncate text-[11px] font-semibold leading-tight">{a.name || a.code}</span>
          {badge(countOf(a.id))}
        </button>
      ))}
    </div>
  )
}

/** The designs an option belongs to, as icons; "+" opens the full grid to toggle them. */
export function AssetLinks({ assets, value, onChange, wholeLabel }: { assets: OptionAsset[]; value: string[]; onChange: (ids: string[]) => void; wholeLabel: string }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  return (
    <div className="grid gap-2">
      <button
        type="button"
        aria-expanded={open}
        aria-label={t('catalog.svc.pickDesigns')}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 flex-wrap items-center gap-1.5 justify-self-start rounded-xl border border-line bg-surface px-2 py-1 text-xs font-semibold text-deep-purple hover:border-soft-purple"
      >
        {value.length === 0 ? (
          <span className="inline-flex items-center gap-1.5 px-1">
            <Layers className="size-4" /> {wholeLabel}
          </span>
        ) : (
          value.slice(0, 6).map((id) => <AssetIcon key={id} asset={assets.find((a) => a.id === id)} className="size-8" />)
        )}
        {value.length > 6 && <span>+{value.length - 6}</span>}
        {assets.length > 0 && <Plus className="size-4" />}
      </button>
      {open && assets.length > 0 && (
        <div className="grid gap-2 rounded-2xl bg-canvas p-2">
          <div className="flex flex-wrap gap-1.5">
            {assets.map((a) => {
              const on = value.includes(a.id)
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={a.name}
                  title={a.name}
                  onClick={() => toggle(a.id)}
                  className={`relative rounded-xl border-2 p-0.5 ${on ? 'border-deep-purple bg-lavender-light' : 'border-transparent hover:border-soft-purple'}`}
                >
                  <AssetIcon asset={a} />
                  {on && (
                    <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-deep-purple text-on-accent">
                      <Check className="size-3" />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-ink-soft">{t('catalog.svc.pickDesignsHint', { whole: wholeLabel })}</p>
        </div>
      )}
    </div>
  )
}

/** The first designs an option is tied to; nothing for service-wide options. */
export function AssetLinksPreview({ ids, assets }: { ids: string[]; assets: OptionAsset[] }) {
  if (!ids.length) return null
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-ink-soft">
      {ids.slice(0, 3).map((id) => (
        <AssetIcon key={id} asset={assets.find((a) => a.id === id)} className="size-8" />
      ))}
      {ids.length > 3 && `+${ids.length - 3}`}
    </span>
  )
}

/** Closed card: its summary is a button that opens it. */
export function SummaryButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={false}
      onClick={onClick}
      className="flex min-h-12 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-3 py-1.5 text-left hover:bg-lavender-light"
    >
      {children}
    </button>
  )
}

/** Number typed with comma or dot. Invalid or missing text is reported as NaN and blocks saving. */
export function AmountInput({
  value,
  onChange,
  suffix,
  label,
  className = '',
}: {
  value: number
  onChange: (n: number) => void
  suffix: string
  label: string
  className?: string
}) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : '')
  // Follow outside changes (duplicate, reset) without fighting what is being typed ("3,").
  useEffect(() => {
    if (Number.isFinite(value) && parsePrice(text) !== value) setText(String(value))
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  const bad = parsePrice(text) === undefined
  return (
    <span className={`relative block ${className}`}>
      <Input
        inputMode="decimal"
        aria-label={label}
        aria-invalid={bad}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          onChange(parsePrice(e.target.value) ?? NaN)
        }}
        className={`pr-8 text-right tabular-nums ${bad ? '!border-rose-ink' : ''}`}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-soft">{suffix}</span>
    </span>
  )
}

export function IconButton({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-11 shrink-0 place-items-center rounded-full text-ink-soft ${danger ? 'hover:bg-rose/50 hover:text-rose-ink' : 'hover:bg-lavender-light hover:text-deep-purple'}`}
    >
      {children}
    </button>
  )
}

export function RowActions({ name, onDuplicate, onDelete }: { name: string; onDuplicate: () => void; onDelete: () => void }) {
  const { t } = useT()
  return (
    <span className="flex">
      <IconButton label={t('catalog.svc.duplicateAria', { name })} onClick={onDuplicate}>
        <Copy className="size-4" />
      </IconButton>
      <IconButton danger label={t('catalog.svc.deleteAria', { name })} onClick={onDelete}>
        <Trash2 className="size-4" />
      </IconButton>
    </span>
  )
}

export function StepIntro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-xl font-semibold">{title}</h3>
      <p className="mt-0.5 text-sm text-ink-soft">{children}</p>
    </div>
  )
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border-2 border-dashed border-soft-purple/60 bg-canvas px-4 py-8 text-center text-sm text-ink-soft">{children}</p>
}

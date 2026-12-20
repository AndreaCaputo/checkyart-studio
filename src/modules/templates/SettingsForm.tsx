import { useEffect, useState, type ReactNode } from 'react'
import { useT } from '@/i18n'
import { Field, Input } from '@/ui/Field'
import { Tabs } from '@/ui/misc'
import { isValidHex } from '@/db/repos'
import { LAVENDER, type GeneratorSettings } from './layout'
import { ASSET_TYPE_OPTIONS } from './labels'

/** Number input that lets the user type freely and commits valid integers. */
export function NumberInput({
  value,
  onChange,
  min = 0,
  max = 20000,
  step = 1,
  disabled,
  suffix = 'px',
  ...rest
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  suffix?: string
  'aria-label'?: string
}) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = (t: string) => {
    const n = Math.round(Number(t))
    if (t.trim() !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
    else setText(String(value))
  }
  return (
    <div className="relative">
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        value={text}
        disabled={disabled}
        onChange={(e) => {
          setText(e.target.value)
          const n = Number(e.target.value)
          if (e.target.value.trim() !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(Math.round(n))
        }}
        onBlur={(e) => commit(e.target.value)}
        className={suffix ? 'pr-10 tabular-nums' : 'tabular-nums'}
        {...rest}
      />
      {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-soft pointer-events-none">{suffix}</span>}
    </div>
  )
}

export function ColorInput({ value, onChange, fallback }: { value: string; onChange: (v: string) => void; fallback: string }) {
  const { t } = useT()
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  return (
    <div className="flex gap-2">
      <input
        type="color"
        value={isValidHex(value) ? value : fallback}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-line bg-white p-1"
        aria-label={t('templates.form.pickColor')}
      />
      <Input
        value={text}
        maxLength={7}
        onChange={(e) => {
          setText(e.target.value)
          if (isValidHex(e.target.value)) onChange(e.target.value.toUpperCase())
        }}
        onBlur={() => setText(value)}
        className="font-mono uppercase"
      />
    </div>
  )
}

function Group({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <fieldset className="grid gap-3">
      <legend className="text-xs font-bold uppercase tracking-[0.16em] text-deep-purple/80 mb-2">{title}</legend>
      {children}
      {note && <p className="text-xs text-ink-soft -mt-1">{note}</p>}
    </fieldset>
  )
}

/**
 * Editable template settings, shared by the generator and the presets manager.
 * `lockAssetType`: in order mode the asset type comes from the commission.
 */
export function SettingsForm({
  value,
  onChange,
  lockAssetType,
  gridError,
}: {
  value: GeneratorSettings
  onChange: (v: GeneratorSettings) => void
  lockAssetType?: boolean
  gridError?: string
}) {
  const { t } = useT()
  const set = <K extends keyof GeneratorSettings>(k: K, v: GeneratorSettings[K]) => onChange({ ...value, [k]: v })
  const canvasMode = value.fitMode === 'canvas'

  return (
    <div className="grid gap-7">
      <Group
        title={t('templates.form.dimensions')}
        note={
          canvasMode
            ? t('templates.form.noteCanvas')
            : t('templates.form.noteContent')
        }
      >
        <Tabs
          value={value.fitMode}
          onChange={(v) => set('fitMode', v)}
          options={[
            { value: 'content', label: t('templates.form.fitContent') },
            { value: 'canvas', label: t('templates.form.fitCanvas') },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field label={canvasMode ? t('templates.form.canvasWidth') : t('templates.form.orientW')}>
            <NumberInput value={value.canvasWidth} min={100} max={8192} onChange={(v) => set('canvasWidth', v)} />
          </Field>
          <Field label={canvasMode ? t('templates.form.canvasHeight') : t('templates.form.orientH')}>
            <NumberInput value={value.canvasHeight} min={100} max={8192} onChange={(v) => set('canvasHeight', v)} />
          </Field>
        </div>
        <Field label={t('templates.form.cellSize')} hint={canvasMode ? t('templates.form.cellSizeHintCanvas') : t('templates.form.cellSizeHint')}>
          <NumberInput value={value.cellSize} min={50} max={4000} disabled={canvasMode} onChange={(v) => set('cellSize', v)} />
        </Field>
      </Group>

      <Group title={t('templates.form.grid')}>
        <Tabs
          value={value.gridMode}
          onChange={(v) => set('gridMode', v)}
          options={[
            { value: 'auto', label: t('templates.form.gridAuto') },
            { value: 'manual', label: t('templates.form.gridManual') },
          ]}
        />
        {value.gridMode === 'manual' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('templates.form.columns')}>
              <NumberInput value={value.columns} min={1} max={60} suffix="" onChange={(v) => set('columns', v)} />
            </Field>
            <Field label={t('templates.form.rows')}>
              <NumberInput value={value.rows} min={1} max={60} suffix="" onChange={(v) => set('rows', v)} />
            </Field>
          </div>
        )}
        {gridError && <p className="text-xs font-semibold text-rose-ink">{gridError}</p>}
      </Group>

      <Group title={t('templates.form.spacing')}>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('templates.form.margin')}>
            <NumberInput value={value.margin} max={2000} onChange={(v) => set('margin', v)} />
          </Field>
          <Field label={t('templates.form.gap')}>
            <NumberInput value={value.gap} max={2000} onChange={(v) => set('gap', v)} />
          </Field>
          <Field label={t('templates.form.labelHeight')} hint={t('templates.form.labelHint')}>
            <NumberInput value={value.labelHeight} max={1000} onChange={(v) => set('labelHeight', v)} />
          </Field>
          <Field label={t('templates.form.headerHeight')}>
            <NumberInput value={value.headerHeight} max={2000} onChange={(v) => set('headerHeight', v)} />
          </Field>
          <Field label={t('templates.form.footerHeight')}>
            <NumberInput value={value.footerHeight} max={1000} onChange={(v) => set('footerHeight', v)} />
          </Field>
        </div>
      </Group>

      <Group title={t('templates.form.style')}>
        <Field label={t('templates.form.background')}>
          <ColorInput value={value.background} fallback={LAVENDER} onChange={(v) => set('background', v)} />
        </Field>
        <Field label={t('templates.form.cellColor')}>
          <ColorInput value={value.cellColor} fallback="#FFFFFF" onChange={(v) => set('cellColor', v)} />
        </Field>
        <Field label={t('templates.form.assetType')} hint={lockAssetType ? t('templates.form.assetTypeLocked') : t('templates.form.assetTypeHint')}>
          <Input
            value={value.assetType}
            list="tpl-asset-types"
            disabled={lockAssetType}
            onChange={(e) => set('assetType', e.target.value)}
          />
          <datalist id="tpl-asset-types">
            {ASSET_TYPE_OPTIONS.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </Field>
        <Field label={t('templates.form.basePose', { pct: Math.round(value.basePoseOpacity * 100) })} hint={t('templates.form.basePoseHint')}>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(value.basePoseOpacity * 100)}
            onChange={(e) => set('basePoseOpacity', Number(e.target.value) / 100)}
            className="h-11 w-full accent-deep-purple"
          />
        </Field>
      </Group>
    </div>
  )
}

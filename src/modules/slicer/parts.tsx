import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Check, EyeOff, Layers, Loader2, SlidersHorizontal, Wand2 } from 'lucide-react'
import { db } from '@/db/db'
import type { Template } from '@/db/types'
import { Button } from '@/ui/Button'
import { Field, Input, SearchInput, Select } from '@/ui/Field'
import { Modal } from '@/ui/Modal'
import { Tag, Thumb } from '@/ui/misc'
import { useBlobUrl } from '@/ui/useFileUrl'
import type { GridSpec } from './core'
import { CHECKER_BG } from './RectEditor'
import type { CellState, SlicerSettings } from './session'

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' })

/* ---------------- template picker ---------------- */

export function TemplatePickerModal({
  open,
  onClose,
  onPick,
  currentId,
}: {
  open: boolean
  onClose: () => void
  onPick: (t: Template | null) => void
  currentId?: string
}) {
  const [q, setQ] = useState('')
  const templates = useLiveQuery(() => db.templates.orderBy('createdAt').reverse().toArray(), [])
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (templates ?? []).filter((t) => !s || `${t.code} ${t.name} ${t.clientName}`.toLowerCase().includes(s))
  }, [templates, q])

  return (
    <Modal open={open} onClose={onClose} title="Choose template" size="lg">
      <div className="grid gap-4">
        <SearchInput value={q} onChange={setQ} placeholder="Cerca per codice, nome o cliente…" />
        <button
          type="button"
          onClick={() => onPick(null)}
          className="flex items-center gap-3 rounded-2xl border border-dashed border-soft-purple p-3 text-left hover:bg-lavender-light min-h-14"
        >
          <span className="grid place-items-center size-12 rounded-xl bg-butter text-butter-ink">
            <SlidersHorizontal className="size-5" />
          </span>
          <span>
            <span className="block font-semibold text-sm">Manual grid</span>
            <span className="block text-xs text-ink-soft">Nessun template salvato: imposti righe, colonne e margini a mano.</span>
          </span>
        </button>
        {templates && list.length === 0 && <p className="text-sm text-ink-soft py-6 text-center">Nessun template trovato.</p>}
        <ul className="grid sm:grid-cols-2 gap-3 max-h-[55vh] overflow-y-auto pr-1">
          {list.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onPick(t)}
                className={`w-full flex items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors ${
                  t.id === currentId ? 'border-deep-purple bg-lavender-light' : 'border-line bg-surface hover:border-soft-purple'
                }`}
              >
                <Thumb fileId={t.pngFileId} className="size-16" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-deep-purple tabular-nums">{t.code}</span>
                  <span className="block font-semibold text-sm truncate">{t.name || 'Senza nome'}</span>
                  <span className="block text-xs text-ink-soft truncate">
                    {t.clientName || '—'} · {fmtDate(t.createdAt)} · {t.cells.length} celle
                  </span>
                </span>
                {t.id === currentId && <Check className="size-5 text-deep-purple shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}

/* ---------------- detection settings ---------------- */

function NumberField({
  label,
  hint,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string
  hint?: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step?: number
}) {
  return (
    <Field label={label} hint={hint}>
      <Input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
        }}
      />
    </Field>
  )
}

export function SettingsCard({ value, onChange }: { value: SlicerSettings; onChange: (s: SlicerSettings) => void }) {
  const set = <K extends keyof SlicerSettings>(k: K, v: SlicerSettings[K]) => onChange({ ...value, [k]: v })
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Detection mode" hint="Auto sceglie per ogni cella in base alla trasparenza.">
        <Select value={value.mode} onChange={(e) => set('mode', e.target.value as SlicerSettings['mode'])}>
          <option value="auto">Auto</option>
          <option value="alpha">Alpha (template nascosto)</option>
          <option value="flattened">Flattened (PNG opaco)</option>
        </Select>
      </Field>
      <NumberField label="Master size (px)" hint="Default 448 = 4 × 112" value={value.masterSize} min={64} max={2048} step={16} onChange={(v) => set('masterSize', v)} />
      <NumberField label="Safety margin (%)" value={value.marginPct} min={0} max={30} step={0.5} onChange={(v) => set('marginPct', v)} />
      <NumberField label="Outward padding (px)" hint="Scansione oltre il bordo cella per non tagliare i tratti." value={value.padding} min={0} max={400} onChange={(v) => set('padding', v)} />
      <NumberField label="Color tolerance" hint="Flattened: distanza dal bianco/sfondo (0–200)." value={value.tolerance} min={2} max={200} onChange={(v) => set('tolerance', v)} />
      <NumberField label="Alpha threshold" hint="Alpha: soglia 0–254." value={value.alphaThreshold} min={0} max={254} onChange={(v) => set('alphaThreshold', v)} />
      <NumberField label="Min speck size (px)" hint="Puntini più piccoli vengono ignorati." value={value.minComponentSize} min={1} max={5000} onChange={(v) => set('minComponentSize', v)} />
    </div>
  )
}

/* ---------------- manual grid ---------------- */

export function GridControls({ value, onChange }: { value: GridSpec; onChange: (g: GridSpec) => void }) {
  const set = <K extends keyof GridSpec>(k: K, v: number) => onChange({ ...value, [k]: v })
  const fields: [keyof GridSpec, string, number, number][] = [
    ['rows', 'Rows', 1, 20],
    ['cols', 'Columns', 1, 20],
    ['gap', 'Gap', 0, 2000],
    ['marginTop', 'Margin top', 0, 4000],
    ['marginBottom', 'Margin bottom', 0, 4000],
    ['marginLeft', 'Margin left', 0, 4000],
    ['marginRight', 'Margin right', 0, 4000],
  ]
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
      {fields.map(([k, label, min, max]) => (
        <NumberField key={k} label={label} value={value[k]} min={min} max={max} onChange={(v) => set(k, v)} />
      ))}
    </div>
  )
}

/* ---------------- crop preview grid ---------------- */

function CropTile({
  cell,
  masterSize,
  onToggle,
  onAdjust,
  onRename,
  editableNames,
}: {
  cell: CellState
  masterSize: number
  onToggle: () => void
  onAdjust: () => void
  onRename: (patch: { code?: string; name?: string }) => void
  editableNames: boolean
}) {
  const url = useBlobUrl(cell.result?.blob)
  const empty = cell.result?.empty
  return (
    <li className={`card p-3 flex flex-col gap-2.5 transition-opacity ${cell.include ? '' : 'opacity-55'}`}>
      <div className="relative aspect-square rounded-2xl overflow-hidden border border-line" style={{ background: CHECKER_BG }}>
        {url && <img src={url} alt={cell.name} className="size-full object-contain" draggable={false} />}
        {cell.status === 'processing' && (
          <span className="absolute inset-0 grid place-items-center bg-surface/60">
            <Loader2 className="size-6 animate-spin text-deep-purple" />
          </span>
        )}
        {cell.status !== 'processing' && empty && (
          <span className="absolute inset-0 grid place-items-center text-xs font-semibold text-ink-soft">Cella vuota</span>
        )}
        {cell.status === 'error' && (
          <span className="absolute inset-0 grid place-items-center p-2 text-center text-xs text-rose-ink bg-rose/40">{cell.error}</span>
        )}
        <span className="absolute top-2 left-2 flex gap-1">
          {cell.result && !empty && <Tag tone={cell.result.mode === 'alpha' ? 'mint' : 'peach'}>{cell.result.mode}</Tag>}
          {cell.crop && <Tag tone="sky">manual</Tag>}
        </span>
      </div>
      {editableNames ? (
        <div className="grid grid-cols-[5rem_1fr] gap-1.5">
          <Input aria-label="Code" value={cell.code} onChange={(e) => onRename({ code: e.target.value })} className="!h-9" />
          <Input aria-label="Name" value={cell.name} onChange={(e) => onRename({ name: e.target.value })} className="!h-9" />
        </div>
      ) : (
        <div className="min-w-0">
          <p className="text-xs font-bold text-deep-purple tabular-nums">{cell.code}</p>
          <p className="text-sm font-semibold truncate">{cell.name}</p>
          {cell.tier && <p className="text-xs text-ink-soft">{cell.tier}</p>}
        </div>
      )}
      <div className="flex gap-1.5">
        <Button size="sm" variant={cell.include ? 'secondary' : 'ghost'} className="flex-1 !h-11" onClick={onToggle} icon={cell.include ? <Check className="size-4" /> : <EyeOff className="size-4" />}>
          {cell.include ? 'Included' : 'Excluded'}
        </Button>
        <Button size="sm" variant="ghost" className="!h-11" onClick={onAdjust} icon={<Wand2 className="size-4" />}>
          Adjust
        </Button>
      </div>
      <p className="sr-only">Master {masterSize}px</p>
    </li>
  )
}

export function CropGrid({
  cells,
  masterSize,
  editableNames,
  onToggle,
  onAdjust,
  onRename,
}: {
  cells: CellState[]
  masterSize: number
  editableNames: boolean
  onToggle: (index: number) => void
  onAdjust: (index: number) => void
  onRename: (index: number, patch: { code?: string; name?: string }) => void
}) {
  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
      {cells.map((c) => (
        <CropTile
          key={c.index}
          cell={c}
          masterSize={masterSize}
          editableNames={editableNames}
          onToggle={() => onToggle(c.index)}
          onAdjust={() => onAdjust(c.index)}
          onRename={(p) => onRename(c.index, p)}
        />
      ))}
    </ul>
  )
}

/* ---------------- recent slice sets ---------------- */

export function RecentSets() {
  const sets = useLiveQuery(() => db.sliceSets.orderBy('createdAt').reverse().limit(8).toArray(), [])
  const templates = useLiveQuery(() => db.templates.toArray(), [])
  if (!sets?.length) return null
  const tplCode = (id?: string) => templates?.find((t) => t.id === id)?.code
  return (
    <section className="mt-12">
      <div className="flex items-center gap-2 mb-4">
        <Layers className="size-5 text-deep-purple" />
        <h2 className="font-display text-2xl font-semibold">Recent slice sets</h2>
      </div>
      <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {sets.map((s) => (
          <li key={s.id}>
            <Link to={`/toolbox/export?set=${s.id}`} className="card flex flex-col gap-3 p-3 hover:border-soft-purple transition-colors min-h-11">
              <div className="flex -space-x-3">
                {s.items.slice(0, 4).map((i) => (
                  <span key={i.fileId} className="rounded-xl ring-2 ring-surface" style={{ background: CHECKER_BG }}>
                    <Thumb fileId={i.fileId} className="size-12 !bg-transparent" />
                  </span>
                ))}
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">{s.clientName || 'Senza cliente'}</p>
                <p className="text-xs text-ink-soft">
                  {fmtDate(s.createdAt)} · {s.items.length} slice · {s.masterSize}px{tplCode(s.templateId) ? ` · ${tplCode(s.templateId)}` : ''}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-deep-purple">
                Export <ArrowRight className="size-4" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

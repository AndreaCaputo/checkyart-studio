import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { LayoutTemplate, Pencil, Plus, Trash2 } from 'lucide-react'
import { db } from '@/db/db'
import { presetsRepo } from '@/db/repos'
import type { Preset } from '@/db/types'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Field, Input } from '@/ui/Field'
import { Modal } from '@/ui/Modal'
import { Swatch, Tag } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { DEFAULT_SETTINGS, normalizeSettings, type GeneratorSettings } from './layout'
import { SettingsForm } from './SettingsForm'

export function useTemplatePresets(): Preset[] | undefined {
  return useLiveQuery(() => db.presets.where('kind').equals('template').sortBy('name'))
}

export function presetSummary(s: GeneratorSettings): string {
  const size = s.fitMode === 'canvas' ? `canvas ${s.canvasWidth}×${s.canvasHeight}` : `celle ${s.cellSize}px`
  const grid = s.gridMode === 'manual' ? `${s.columns}×${s.rows}` : 'griglia auto'
  return `${size} · ${grid} · gap ${s.gap} · margine ${s.margin}`
}

/** Modal to create or edit a template preset (name + full settings). */
export function PresetEditor({
  open,
  preset,
  initial,
  onClose,
}: {
  open: boolean
  preset?: Preset
  initial?: GeneratorSettings
  onClose: (saved?: Preset) => void
}) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [settings, setSettings] = useState<GeneratorSettings>(DEFAULT_SETTINGS)
  const [busy, setBusy] = useState(false)
  const [lastOpen, setLastOpen] = useState(false)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setName(preset?.name ?? '')
      setSettings(normalizeSettings((preset?.data as GeneratorSettings | undefined) ?? initial))
    }
  }

  const save = async () => {
    const n = name.trim()
    if (!n) return toast('Dai un nome al preset.', 'error')
    setBusy(true)
    try {
      if (preset) {
        await presetsRepo.update(preset.id, { name: n, data: settings })
        toast('Preset aggiornato.')
        onClose({ ...preset, name: n, data: settings })
      } else {
        const rec = await presetsRepo.create({ kind: 'template', name: n, builtIn: false, data: settings })
        toast('Preset salvato.')
        onClose(rec)
      }
    } catch (e) {
      toast(`Salvataggio non riuscito: ${(e as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      size="lg"
      title={preset ? `Edit preset · ${preset.name}` : 'New Template Preset'}
      onClose={() => onClose()}
      footer={
        <>
          <Button variant="ghost" onClick={() => onClose()} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? 'Salvo…' : 'Save Preset'}
          </Button>
        </>
      }
    >
      <div className="grid gap-6">
        <Field label="Preset name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Emote 1000px lavanda" autoFocus />
        </Field>
        <SettingsForm value={settings} onChange={setSettings} />
      </div>
    </Modal>
  )
}

/** Settings → list / create / rename / edit / delete template presets. */
export function TemplatePresetsManager() {
  const presets = useTemplatePresets()
  const toast = useToast()
  const [editing, setEditing] = useState<Preset | undefined>()
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState<Preset | undefined>()
  const [newName, setNewName] = useState('')
  const [deleting, setDeleting] = useState<Preset | undefined>()

  const rename = async () => {
    if (!renaming || !newName.trim()) return
    await presetsRepo.update(renaming.id, { name: newName.trim() })
    toast('Preset rinominato.')
    setRenaming(undefined)
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft max-w-xl">
          Preset riutilizzabili per il Template Generator: dimensioni celle, spaziature, colori e griglia.
        </p>
        <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
          New Preset
        </Button>
      </div>

      {presets && presets.length === 0 && (
        <div className="rounded-2xl border border-dashed border-soft-purple/60 bg-canvas p-6 text-center text-sm text-ink-soft">
          <LayoutTemplate className="mx-auto mb-2 size-6 text-deep-purple" />
          Nessun preset. Creane uno qui o con “Save as preset” dal Template Generator.
        </div>
      )}

      <ul className="grid gap-2">
        {presets?.map((p) => {
          const s = normalizeSettings(p.data as GeneratorSettings)
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <span className="flex -space-x-2">
                <Swatch hex={s.background} size="size-9" />
                <Swatch hex={s.cellColor} size="size-9" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold truncate">
                  {p.name} {p.builtIn && <Tag tone="plain">built-in</Tag>}
                </p>
                <p className="text-xs text-ink-soft truncate">{presetSummary(s)}</p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setRenaming(p)
                    setNewName(p.name)
                  }}
                >
                  Rename
                </Button>
                <Button variant="secondary" size="sm" icon={<Pencil className="size-4" />} onClick={() => setEditing(p)}>
                  Edit
                </Button>
                <Button variant="ghost" size="sm" aria-label={`Elimina ${p.name}`} onClick={() => setDeleting(p)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          )
        })}
      </ul>

      <PresetEditor open={creating || !!editing} preset={editing} onClose={() => {
          setCreating(false)
          setEditing(undefined)
        }}
      />

      <Modal
        open={!!renaming}
        size="sm"
        title="Rename preset"
        onClose={() => setRenaming(undefined)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(undefined)}>
              Annulla
            </Button>
            <Button onClick={rename} disabled={!newName.trim()}>
              Rename
            </Button>
          </>
        }
      >
        <Field label="Nome">
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && rename()} />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Eliminare il preset?"
        danger
        confirmLabel="Delete"
        onCancel={() => setDeleting(undefined)}
        onConfirm={async () => {
          if (!deleting) return
          await presetsRepo.remove(deleting.id)
          toast('Preset eliminato.')
          setDeleting(undefined)
        }}
      >
        <p>
          “{deleting?.name}” verrà eliminato. I template già generati non cambiano: hanno le loro impostazioni salvate.
        </p>
      </ConfirmDialog>
    </div>
  )
}

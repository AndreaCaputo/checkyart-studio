import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2, X } from 'lucide-react'
import { db } from '@/db/db'
import { newPaletteColor, palettesRepo } from '@/db/repos'
import type { SavedPalette } from '@/db/types'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { inputClass } from '@/ui/Field'
import { useToast } from '@/ui/Toast'
import { normalizeHex } from '@/modules/commissions/logic'
import { useT } from '@/i18n'

/** Palette library: reusable named palettes (also fed from commissions via "Salva in libreria"). */
export function PaletteLibrary() {
  const { t } = useT()
  const toast = useToast()
  const palettes = useLiveQuery(() => db.palettes.orderBy('createdAt').reverse().toArray(), [])
  const [toDelete, setToDelete] = useState<SavedPalette | null>(null)

  const save = (p: SavedPalette, patch: Partial<SavedPalette>) => palettesRepo.update(p.id, patch)

  return (
    <div className="grid gap-3">
      <Button
        size="sm"
        variant="secondary"
        className="justify-self-start"
        icon={<Plus className="size-4" />}
        onClick={() => palettesRepo.create({ name: t('settings.palette.newName'), colors: [newPaletteColor()] })}
      >
        {t('settings.palette.newName')}
      </Button>
      {palettes?.length === 0 && <p className="text-sm text-ink-soft">{t('settings.palette.empty')}</p>}
      {palettes?.map((p) => (
        <div key={p.id} className="rounded-2xl border border-line p-3 grid gap-2">
          <div className="flex gap-2">
            <input aria-label={t('settings.palette.nameAria')} defaultValue={p.name} onBlur={(e) => e.target.value !== p.name && save(p, { name: e.target.value })} className={`${inputClass} h-10 font-semibold`} />
            <button type="button" aria-label={t('settings.palette.deleteAria')} onClick={() => setToDelete(p)} className="grid place-items-center size-10 shrink-0 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink">
              <Trash2 className="size-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            {p.colors.map((c, i) => (
              <span key={c.id} className="flex items-center gap-1 bg-canvas rounded-full pl-1 pr-1.5 py-1">
                <label className="relative size-7 rounded-full border border-ink/10 overflow-hidden cursor-pointer" style={{ background: c.hex }}>
                  <input
                    type="color"
                    aria-label={t('settings.palette.colorAria', { hex: c.hex })}
                    value={c.hex}
                    onChange={(e) => save(p, { colors: p.colors.map((x, j) => (j === i ? { ...x, hex: normalizeHex(e.target.value) ?? x.hex } : x)) })}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </label>
                <span className="font-mono text-xs">{c.hex}</span>
                <button type="button" aria-label={t('settings.palette.removeColor')} onClick={() => save(p, { colors: p.colors.filter((_, j) => j !== i) })} className="text-ink-soft hover:text-rose-ink">
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
            <button type="button" aria-label={t('settings.palette.addColor')} onClick={() => save(p, { colors: [...p.colors, newPaletteColor()] })} className="grid place-items-center size-9 rounded-full border-2 border-dashed border-soft-purple text-deep-purple">
              <Plus className="size-4" />
            </button>
          </div>
        </div>
      ))}
      <ConfirmDialog
        open={!!toDelete}
        title={t('settings.palette.deleteTitle')}
        danger
        confirmLabel={t('common.delete')}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) await palettesRepo.remove(toDelete.id)
          setToDelete(null)
          toast(t('settings.palette.deleted'))
        }}
      >
        <p>{t('settings.palette.deleteBody')}</p>
      </ConfirmDialog>
    </div>
  )
}

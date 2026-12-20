import { useEffect, useState } from 'react'
import { Archive, ArchiveRestore, Plus, Trash2 } from 'lucide-react'
import { useT } from '@/i18n'
import { categoriesRepo } from '@/db/repos'
import { CATEGORY_KIND_LABEL, type CategoryKind, type Service, type ServiceCategory } from '@/db/types'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Field, Input, Select } from '@/ui/Field'
import { useToast } from '@/ui/Toast'
import { DragHandle, SidePanel } from './parts'
import { useSortable } from './useSortable'

const KINDS = Object.keys(CATEGORY_KIND_LABEL) as CategoryKind[]

/** Side panel: create, rename, change kind, archive, delete (empty only) and reorder categories. */
export function CategoryManager({
  open,
  onClose,
  categories,
  services,
}: {
  open: boolean
  onClose: () => void
  categories: ServiceCategory[]
  services: Service[]
}) {
  const { t, tp } = useT()
  const toast = useToast()
  const [order, setOrder] = useState<string[] | null>(null)
  const [newName, setNewName] = useState('')
  const [newKind, setNewKind] = useState<CategoryKind>('custom')
  const [deleting, setDeleting] = useState<ServiceCategory>()

  const liveIds = categories.map((c) => c.id)
  const ids = order && order.length === liveIds.length ? order : liveIds
  useEffect(() => {
    if (order && order.join() === liveIds.join()) setOrder(null)
  }, [order, liveIds.join()])

  const byId = new Map(categories.map((c) => [c.id, c]))
  const count = (id: string) => services.filter((s) => s.categoryId === id).length

  const sortable = useSortable(ids, (next) => {
    setOrder(next)
    void categoriesRepo.reorder(next)
  })

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn()
      if (ok) toast(ok)
    } catch (e) {
      toast(e instanceof Error ? e.message : t('catalog.services.opFailed'), 'error')
    }
  }

  const create = async () => {
    const name = newName.trim()
    if (!name) return
    if (categories.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) {
      toast(t('catalog.cats.exists', { name }), 'error')
      return
    }
    await run(() => categoriesRepo.create({ name, kind: newKind }), t('catalog.cats.created', { name }))
    setNewName('')
  }

  return (
    <SidePanel open={open} onClose={onClose} title={t('catalog.services.manageCategories')} eyebrow={t('catalog.cats.eyebrow')}>
      <div className="grid gap-5">
        <p className="text-sm text-ink-soft">
          {t('catalog.cats.introA')}<b>{t('catalog.cats.introKind')}</b>{t('catalog.cats.introB')}
        </p>

        <ul ref={sortable.containerRef} className="grid gap-2">
          {ids.map((id) => {
            const c = byId.get(id)
            if (!c) return null
            const n = count(id)
            return (
              <li
                key={id}
                ref={sortable.rowRef(id)}
                style={sortable.rowStyle(id)}
                className={`flex flex-wrap items-center gap-2 rounded-2xl border bg-surface p-2 ${sortable.draggingId === id ? 'border-deep-purple shadow-lg' : 'border-line'} ${
                  c.archived ? 'opacity-60' : ''
                }`}
              >
                <DragHandle label={t('catalog.services.reorder', { name: c.name })} active={sortable.draggingId === id} {...sortable.handleProps(id)} />
                <CategoryName category={c} onSave={(name) => run(() => categoriesRepo.update(c.id, { name }), t('catalog.cats.renamed'))} />
                <Select
                  className="!w-28"
                  value={c.kind}
                  aria-label={t('catalog.cats.kindOf', { name: c.name })}
                  onChange={(e) => run(() => categoriesRepo.update(c.id, { kind: e.target.value as CategoryKind }), t('catalog.cats.kindUpdated'))}
                >
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {CATEGORY_KIND_LABEL[k]}
                    </option>
                  ))}
                </Select>
                <span className="text-xs text-ink-soft w-20 text-center tabular-nums">{tp('catalog.cats.services', n)}</span>
                <button
                  type="button"
                  aria-label={c.archived ? t('catalog.cats.restoreAria', { name: c.name }) : t('catalog.cats.archiveAria', { name: c.name })}
                  title={c.archived ? t('catalog.cats.restoreTitle') : t('catalog.cats.archiveTitle')}
                  onClick={() => run(() => categoriesRepo.update(c.id, { archived: !c.archived }), c.archived ? t('catalog.cats.restored') : t('catalog.cats.archived'))}
                  className="grid place-items-center size-11 rounded-full text-ink-soft hover:bg-lavender-light hover:text-deep-purple"
                >
                  {c.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                </button>
                <button
                  type="button"
                  aria-label={t('catalog.cats.deleteAria', { name: c.name })}
                  disabled={n > 0}
                  title={n > 0 ? t('catalog.cats.deleteBlocked') : t('catalog.cats.deleteEmpty')}
                  onClick={() => setDeleting(c)}
                  className="grid place-items-center size-11 rounded-full text-ink-soft hover:bg-rose/50 hover:text-rose-ink disabled:opacity-35 disabled:pointer-events-none"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            )
          })}
        </ul>

        <form
          className="grid gap-3 rounded-2xl bg-lavender-light/50 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            void create()
          }}
        >
          <p className="text-sm font-semibold">{t('catalog.cats.newCategory')}</p>
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t('common.name')} className="flex-1 min-w-40">
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('catalog.cats.namePlaceholder')} />
            </Field>
            <Field label={t('catalog.cats.kind')} className="w-32">
              <Select value={newKind} onChange={(e) => setNewKind(e.target.value as CategoryKind)}>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_KIND_LABEL[k]}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" icon={<Plus className="size-4" />} disabled={!newName.trim()}>
              {t('catalog.cats.create')}
            </Button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={!!deleting}
        danger
        title={t('catalog.cats.deleteTitle')}
        confirmLabel={t('common.delete')}
        onCancel={() => setDeleting(undefined)}
        onConfirm={() => {
          const c = deleting
          setDeleting(undefined)
          if (c) void run(() => categoriesRepo.remove(c.id), t('catalog.cats.deleted', { name: c.name }))
        }}
      >
        <p>
          {t('catalog.cats.deleteBodyA')}<b>{deleting?.name}</b>{t('catalog.cats.deleteBodyB')}
        </p>
      </ConfirmDialog>
    </SidePanel>
  )
}

function CategoryName({ category, onSave }: { category: ServiceCategory; onSave: (name: string) => void }) {
  const { t } = useT()
  const [v, setV] = useState(category.name)
  useEffect(() => setV(category.name), [category.name])
  const commit = () => {
    const name = v.trim()
    if (!name) setV(category.name)
    else if (name !== category.name) onSave(name)
  }
  return (
    <Input
      className="flex-1 min-w-32 font-semibold"
      value={v}
      aria-label={t('catalog.cats.nameAria')}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') setV(category.name)
      }}
    />
  )
}

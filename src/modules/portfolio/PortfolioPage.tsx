import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowUpDown, Eye, EyeOff, Images, Palette } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { portfolioRepo } from '@/db/repos'
import type { PortfolioWork } from '@/db/types'
import { tagsOf } from '@/lib/publicPortfolio'
import { cleanFilename } from '@/modules/catalog/naming'
import { DragHandle } from '@/modules/catalog/parts'
import { useSortable } from '@/modules/catalog/useSortable'
import { Button } from '@/ui/Button'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { EmptyState, Tag, Thumb } from '@/ui/misc'
import { PageHeader } from '@/ui/PageHeader'
import { useToast } from '@/ui/Toast'
import { CatalogPickerModal } from './CatalogPickerModal'
import { TagFilter } from './TagFilter'
import { usePortfolioImport, type ImportSource } from './usePortfolioImport'
import { WorkModal } from './WorkModal'

export function PortfolioPage() {
  const { t, tp } = useT()
  const works = useLiveQuery(() => db.portfolio.orderBy('sortOrder').toArray(), [])
  const { run: importWorks, progress } = usePortfolioImport()
  const [tag, setTag] = useState<string>()
  const run = (sources: ImportSource[]) => {
    setTag(undefined) // new works must not end up behind an active filter
    void importWorks(sources)
  }
  const [editId, setEditId] = useState<string>()
  const [picking, setPicking] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const tags = useMemo(() => tagsOf(works ?? []), [works])
  const active = tag && tags.includes(tag) ? tag : undefined
  const shown = (works ?? []).filter((w) => !active || w.tags.includes(active))
  const editing = works?.find((w) => w.id === editId)
  const hidden = (works ?? []).filter((w) => !w.visible).length

  return (
    <div>
      <PageHeader
        eyebrow={t('portfolio.eyebrow')}
        title={t('portfolio.title')}
        description={t('portfolio.description')}
        actions={
          <Link
            to="/portfolio/preview"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-lavender-light px-4 text-sm font-semibold text-deep-purple hover:bg-lavender"
          >
            <Eye className="size-4" /> {t('portfolio.asClient')}
          </Link>
        }
      />
      {progress ? (
        <div className="card p-5 mb-6 grid gap-2" role="status">
          <p className="text-sm font-semibold">{t('portfolio.importing', { done: progress.done, total: progress.total })}</p>
          <progress className="w-full h-2 accent-deep-purple" value={progress.done} max={progress.total} />
        </div>
      ) : (
        <div className="mb-6 grid gap-2">
          <ImageDropzone
            multiple
            compact={!!works?.length}
            label={t('portfolio.drop')}
            hint={t('portfolio.dropHint')}
            onFiles={(files) => run(files.map((f) => ({ name: f.name, title: cleanFilename(f.name) || t('portfolio.untitled'), blob: async () => f })))}
          />
          <p className="text-xs text-ink-soft">{t('portfolio.copyNote')}</p>
        </div>
      )}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Button variant="secondary" icon={<Images className="size-4" />} disabled={!!progress} onClick={() => setPicking(true)}>
          {t('portfolio.fromCatalog')}
        </Button>
        {(works?.length ?? 0) > 1 && (
          <Button variant={ordering ? 'primary' : 'secondary'} icon={<ArrowUpDown className="size-4" />} onClick={() => setOrdering((o) => !o)}>
            {ordering ? t('common.done') : t('portfolio.reorder')}
          </Button>
        )}
        {!!works?.length && (
          <p className="text-sm text-ink-soft sm:ml-auto">
            {tp('portfolio.count', works.length)}
            {hidden > 0 && ` · ${tp('portfolio.hiddenCount', hidden)}`}
          </p>
        )}
      </div>

      {works && !works.length && !progress && <EmptyState icon={Palette} title={t('portfolio.empty.title')} description={t('portfolio.empty.body')} />}
      {works && works.length > 0 && ordering && <ReorderList works={works} />}
      {works && works.length > 0 && !ordering && (
        <>
          <TagFilter tags={tags} value={active} onChange={setTag} />
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
            {shown.map((w) => (
              <li key={w.id}>
                <button
                  type="button"
                  onClick={() => setEditId(w.id)}
                  aria-label={t('portfolio.editAria', { title: w.title })}
                  className="card group grid w-full gap-2 p-2.5 text-left transition-colors hover:border-soft-purple"
                >
                  <span className="relative block">
                    <Thumb fileId={w.thumbFileId} alt="" className={`aspect-square w-full ${w.visible ? '' : 'opacity-45'}`} />
                    {!w.visible && (
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-ink-soft">
                        <EyeOff className="size-3.5" /> {t('portfolio.hidden')}
                      </span>
                    )}
                  </span>
                  <span className="truncate px-1 text-sm font-semibold">{w.title}</span>
                  {w.tags.length > 0 && (
                    <span className="flex flex-wrap gap-1 px-1 pb-1">
                      {w.tags.slice(0, 3).map((x) => (
                        <Tag key={x}>{x}</Tag>
                      ))}
                      {w.tags.length > 3 && <Tag tone="plain">+{w.tags.length - 3}</Tag>}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {editing && <WorkModal key={editing.id} work={editing} knownTags={tags} onClose={() => setEditId(undefined)} />}
      {picking && <CatalogPickerModal onClose={() => setPicking(false)} onPick={run} />}
    </div>
  )
}

function ReorderList({ works }: { works: PortfolioWork[] }) {
  const { t } = useT()
  const toast = useToast()
  // Optimistic order while the save is on its way.
  const [local, setLocal] = useState<string[]>()
  const byId = new Map(works.map((w) => [w.id, w]))
  const ids = local && local.length === works.length && local.every((id) => byId.has(id)) ? local : works.map((w) => w.id)
  const sortable = useSortable(ids, (next) => {
    setLocal(next)
    portfolioRepo.reorder(next).catch((e: Error) => {
      setLocal(undefined)
      toast(t('common.error', { message: e.message }), 'error')
    })
  })
  return (
    <>
      <p className="mb-2 text-xs text-ink-soft">{t('portfolio.reorderHint')}</p>
      <ul ref={sortable.containerRef} className="grid gap-2">
        {ids.map((id) => {
          const w = byId.get(id)!
          return (
            <li key={id} ref={sortable.rowRef(id)} style={sortable.rowStyle(id)} className="card flex items-center gap-3 p-2">
              <Thumb fileId={w.thumbFileId} className="size-14" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{w.title}</span>
              {!w.visible && <Tag tone="plain">{t('portfolio.hidden')}</Tag>}
              <DragHandle label={t('catalog.services.reorder', { name: w.title })} active={sortable.draggingId === id} {...sortable.handleProps(id)} />
            </li>
          )
        })}
      </ul>
    </>
  )
}

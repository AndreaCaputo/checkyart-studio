import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Images, Pencil, Plus, Upload } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { ASSET_TYPE_LABEL, ASSET_TYPES, SERVICE_STATUS_LABEL, type AssetType, type CatalogItem, type Service, type ServiceCategory } from '@/db/types'
import { timedStatus } from '@/lib/queue'
import { Button } from '@/ui/Button'
import { SearchInput, Select } from '@/ui/Field'
import { EmptyState, Tabs, Tag, Thumb } from '@/ui/misc'
import { filterAssets, groupByService, membership, resolveCategoryParam, sortServices, type AssetStatusFilter } from './assets'
import { AssetPanel, type AssetDefaults } from './AssetPanel'
import { BulkImportPanel } from './BulkImportPanel'
import { formatPrice } from './naming'
import { ServiceCover, STATUS_TONE } from './parts'

type View = 'services' | 'all'

/**
 * Assets: Category → Service → Assets (grouped) or a flat searchable list.
 * Query params: ?new=1[&category=ych|custom|badge|<id>][&service=<id>] opens creation,
 * ?asset=<id> opens an asset, ?view=all switches view.
 */
export function CatalogPage() {
  const { t, tp } = useT()
  const [params, setParams] = useSearchParams()
  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [], [] as ServiceCategory[])
  const services = useLiveQuery(() => db.services.toArray(), [], [] as Service[])
  const items = useLiveQuery(() => db.catalogItems.toArray(), [], [] as CatalogItem[])
  const loaded = useLiveQuery(() => db.catalogItems.count().then(() => true), [], false)

  const view: View = params.get('view') === 'all' ? 'all' : 'services'
  const [query, setQuery] = useState('')
  const [type, setType] = useState<AssetType | 'all'>('all')
  const [status, setStatus] = useState<AssetStatusFilter>('active')
  const [service, setService] = useState<string>(params.get('service') && params.get('new') !== '1' ? params.get('service')! : 'all')
  const [bulk, setBulk] = useState<File[] | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const member = useMemo(() => membership(services, categories), [services, categories])
  const sortedServices = useMemo(() => sortServices(services, categories), [services, categories])
  const filtered = useMemo(() => filterAssets(items, { query, assetType: type, status, service }, member), [items, query, type, status, service, member])
  const grouped = useMemo(() => groupByService(categories, services, items, { visible: new Set(filtered.map((i) => i.id)) }), [categories, services, items, filtered])

  /* ---------- panel state lives in the URL ---------- */
  const creating = params.get('new') === '1'
  const editingId = params.get('asset')
  const editing = editingId ? items.find((i) => i.id === editingId) : undefined
  const defaults: AssetDefaults = useMemo(() => {
    const catId = resolveCategoryParam(params.get('category'), categories)
    const svc = params.get('service')
    const svcObj = services.find((s) => s.id === svc)
    const isBadge = params.get('category') === 'badge' || catId === 'cat-badges'
    return { assetType: svcObj?.assetType ?? (isBadge ? 'badge' : 'emote'), serviceIds: svcObj ? [svcObj.id] : [] }
  }, [params, categories, services])

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }
  const closePanel = () => update({ new: null, asset: null, category: null, service: null })
  const openAsset = (id: string) => update({ new: null, category: null, service: null, asset: id })

  const filtersActive = query || type !== 'all' || status !== 'active' || service !== 'all'

  return (
    <div
      onDragOver={(e) => {
        if (creating || editing || bulk || (e.target as Element).closest?.("dialog")) return
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragOver(true)
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
      onDrop={(e) => {
        if (creating || editing || bulk || (e.target as Element).closest?.("dialog")) return
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        setDragOver(false)
        setBulk(Array.from(e.dataTransfer.files))
      }}
      className={`grid gap-6 rounded-3xl transition-colors ${dragOver ? 'ring-2 ring-deep-purple ring-offset-4 bg-lavender-light/50' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          value={view}
          onChange={(v) => update({ view: v === 'all' ? 'all' : null })}
          options={[
            { value: 'services', label: t('catalog.page.viewByService') },
            { value: 'all', label: t('catalog.page.viewAll'), count: filtered.length },
          ]}
        />
        <div className="flex-1" />
        <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>
          {t('catalog.page.upload')}
        </Button>
        <Button icon={<Plus className="size-4" />} onClick={() => update({ new: '1', asset: null })}>
          {t('catalog.page.newAsset')}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const f = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (f.length) setBulk(f)
          }}
        />
      </div>

      <div className="card p-3 flex flex-wrap items-center gap-2">
        <SearchInput className="flex-1 min-w-52" value={query} onChange={setQuery} placeholder={t('catalog.page.searchPlaceholder')} />
        <Select className="!w-36" value={type} onChange={(e) => setType(e.target.value as AssetType | 'all')} aria-label={t('catalog.page.type')}>
          <option value="all">{t('catalog.page.allTypes')}</option>
          {ASSET_TYPES.map((ty) => (
            <option key={ty} value={ty}>
              {ASSET_TYPE_LABEL[ty]}
            </option>
          ))}
        </Select>
        <Select className="!w-36" value={status} onChange={(e) => setStatus(e.target.value as AssetStatusFilter)} aria-label={t('catalog.page.status')}>
          <option value="active">{t('catalog.page.active')}</option>
          <option value="archived">{t('catalog.page.archived')}</option>
          <option value="all">{t('catalog.page.allStatuses')}</option>
        </Select>
        <Select className="!w-52" value={service} onChange={(e) => setService(e.target.value)} aria-label={t('catalog.page.service')}>
          <option value="all">{t('catalog.page.allServices')}</option>
          <option value="none">{t('catalog.page.noService')}</option>
          {sortedServices.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {timedStatus(s) !== 'open' ? ` (${SERVICE_STATUS_LABEL[timedStatus(s)]})` : ''}
            </option>
          ))}
        </Select>
        {filtersActive && (
          <Button
            variant="ghost"
            onClick={() => {
              setQuery('')
              setType('all')
              setStatus('active')
              setService('all')
            }}
          >
            {t('catalog.page.reset')}
          </Button>
        )}
      </div>

      {!loaded ? (
        <p className="text-sm text-ink-soft">{t('common.loading')}</p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Images}
          title={t('catalog.page.emptyTitle')}
          description={t('catalog.page.emptyDescription')}
          action={<Button onClick={() => update({ new: '1' })}>{t('catalog.page.newAsset')}</Button>}
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Images} title={t('catalog.page.noneTitle')} description={t('catalog.page.noneDescription')} />
      ) : view === 'all' ? (
        <AssetGrid items={filtered} member={member} onOpen={openAsset} />
      ) : (
        <div className="grid gap-10">
          {grouped.groups.map((g) => (
            <section key={g.category?.id ?? 'none'} className="grid gap-5">
              <h3 className="text-sm font-bold uppercase tracking-[0.18em] text-deep-purple">
                ({g.category?.name ?? t('catalog.page.noCategory')}){g.category?.archived && <span className="ml-2 text-ink-soft normal-case tracking-normal">{t('catalog.page.categoryArchived')}</span>}
              </h3>
              {g.services.map(({ service: s, items: list }) => (
                <div key={s.id} className="grid gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <ServiceCover service={s} className="w-20" />
                    <div className="flex-1 min-w-48">
                      <p className="font-display text-xl font-semibold leading-tight">{s.name}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                        <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_TONE[timedStatus(s)]}`}>{SERVICE_STATUS_LABEL[timedStatus(s)]}</span>
                        <span className="font-bold text-deep-purple tracking-wider">{s.prefix}</span>
                        <span>
                          {list.length !== s.catalogItemIds.length
                            ? t('catalog.page.designsOf', { n: list.length, total: s.catalogItemIds.length })
                            : tp('catalog.page.designs', list.length)}
                        </span>
                        {s.price !== undefined && <span>· {t('catalog.page.perAsset', { price: formatPrice(s.price) })}</span>}
                      </p>
                    </div>
                    <Link
                      to={`/catalog/services/${s.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-11 text-sm font-semibold text-deep-purple bg-lavender-light hover:bg-lavender"
                    >
                      <Pencil className="size-4" /> {t('catalog.page.editService')}
                    </Link>
                    <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => update({ new: '1', asset: null, service: s.id })}>
                      {t('catalog.page.addAsset')}
                    </Button>
                  </div>
                  <AssetGrid items={list} member={member} onOpen={openAsset} hideServiceId={s.id} />
                </div>
              ))}
            </section>
          ))}
          {grouped.unassigned.length > 0 && (
            <section className="grid gap-3">
              <h3 className="text-sm font-bold uppercase tracking-[0.18em] text-ink-soft">({t('catalog.page.noService')})</h3>
              <p className="text-xs text-ink-soft -mt-1">{t('catalog.page.unassignedHint')}</p>
              <AssetGrid items={grouped.unassigned} member={member} onOpen={openAsset} />
            </section>
          )}
        </div>
      )}

      <AssetPanel
        open={creating || !!editing}
        asset={editing}
        defaults={defaults}
        items={items}
        services={sortedServices}
        categories={categories}
        memberIds={editing ? (member.get(editing.id) ?? []).map((s) => s.id) : []}
        onClose={closePanel}
        onOpenAsset={openAsset}
      />
      <BulkImportPanel
        open={!!bulk}
        initialFiles={bulk ?? []}
        defaultServiceIds={service !== 'all' && service !== 'none' ? [service] : []}
        items={items}
        services={sortedServices}
        categories={categories}
        onClose={() => setBulk(null)}
      />
    </div>
  )
}

function AssetGrid({
  items,
  member,
  onOpen,
  hideServiceId,
}: {
  items: CatalogItem[]
  member: Map<string, Service[]>
  onOpen: (id: string) => void
  hideServiceId?: string
}) {
  const { t, tp } = useT()
  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
      {items.map((i) => {
        const svcs = (member.get(i.id) ?? []).filter((s) => s.id !== hideServiceId)
        return (
          <button
            type="button"
            key={i.id}
            onClick={() => onOpen(i.id)}
            className={`card overflow-hidden text-left transition-colors hover:border-soft-purple focus-visible:border-deep-purple ${i.status === 'archived' ? 'opacity-65' : ''}`}
          >
            <div className="relative aspect-square bg-lavender-light p-2.5">
              <Thumb fileId={i.imageFileId} alt={i.name} className="size-full !bg-transparent" />
              <span className="absolute top-2 left-2 rounded-full bg-surface/90 px-2.5 py-0.5 text-xs font-bold tracking-wide text-deep-purple">{i.code}</span>
              {i.status === 'archived' && <span className="absolute top-2 right-2 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] text-surface">{t('catalog.page.archived')}</span>}
            </div>
            <div className="p-3 grid gap-1.5">
              <p className="font-semibold leading-snug">{i.name}</p>
              <div className="flex flex-wrap gap-1">
                {i.assetType !== 'emote' && <Tag tone="sky">{ASSET_TYPE_LABEL[i.assetType]}</Tag>}
                {i.price !== undefined && <Tag tone="butter">{formatPrice(i.price)}</Tag>}
                {hideServiceId
                  ? svcs.length > 0 && <Tag tone="plain">{tp('catalog.page.servicesPlus', svcs.length)}</Tag>
                  : svcs.length === 0
                    ? <Tag tone="plain">{t('catalog.page.noServiceTag')}</Tag>
                    : svcs.slice(0, 2).map((s) => (
                        <Tag key={s.id} tone="peach">
                          {s.name}
                        </Tag>
                      ))}
                {!hideServiceId && svcs.length > 2 && <Tag tone="plain">+{svcs.length - 2}</Tag>}
              </div>
            </div>
          </button>
        )
      })}
    </div>
  )
}

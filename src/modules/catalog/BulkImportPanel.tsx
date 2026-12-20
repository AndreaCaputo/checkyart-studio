import { useEffect, useMemo, useState } from 'react'
import { Upload } from 'lucide-react'
import { useT } from '@/i18n'
import { peekAssetCode } from '@/db/codes'
import { saveFile } from '@/db/files'
import { catalogRepo, fallbackAssetPrefix } from '@/db/repos'
import { useCodePrefixes } from '@/db/useCodePrefixes'
import { ASSET_TYPE_LABEL, type AssetType, type CatalogItem, type Service, type ServiceCategory } from '@/db/types'
import { Button } from '@/ui/Button'
import { Field, Select } from '@/ui/Field'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { useToast } from '@/ui/Toast'
import { nameClashes, relinkSameAs } from './assets'
import { previewCodes } from './naming'
import { ServicePicker, SidePanel } from './parts'
import { PendingRow } from './PendingAssets'
import { pendingBlocker, preparePending, type PendingAsset } from './uploads'

/** Upload several images at once: one asset per image, name from the file, duplicate checks first. */
export function BulkImportPanel({
  open,
  initialFiles,
  defaultServiceIds = [],
  items,
  services,
  categories,
  onClose,
}: {
  open: boolean
  initialFiles: File[]
  defaultServiceIds?: string[]
  items: CatalogItem[]
  services: Service[]
  categories: ServiceCategory[]
  onClose: () => void
}) {
  const { t } = useT()
  const toast = useToast()
  const [list, setList] = useState<PendingAsset[]>([])
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [assetType, setAssetType] = useState<AssetType>('emote')
  const [peek, setPeek] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [preparing, setPreparing] = useState(false)

  const add = async (files: File[], base: PendingAsset[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (!imgs.length) return
    setPreparing(true)
    try {
      const fresh = await preparePending(imgs, base)
      setList((cur) => [...cur, ...fresh])
    } finally {
      setPreparing(false)
    }
  }

  useEffect(() => {
    if (!open) return
    setList([])
    setBusy(false)
    setServiceIds(defaultServiceIds)
    const first = services.find((s) => s.id === defaultServiceIds[0])
    setAssetType(first?.assetType ?? 'emote')
    void add(initialFiles, [])
  }, [open, initialFiles]) // eslint-disable-line react-hooks/exhaustive-deps

  const codePrefixes = useCodePrefixes()
  const byService = useMemo(() => new Map(services.map((s) => [s.id, s])), [services])
  const first = serviceIds.map((id) => byService.get(id)).find(Boolean)
  const prefix = first?.prefix ?? fallbackAssetPrefix(assetType, codePrefixes)
  useEffect(() => {
    if (!open) return
    let alive = true
    void peekAssetCode(prefix).then((p) => alive && setPeek(p))
    return () => {
      alive = false
    }
  }, [open, prefix])

  const codes = previewCodes(peek, prefix, list.length)
  const inServices = useMemo(() => {
    const ids = new Set(serviceIds.flatMap((id) => byService.get(id)?.catalogItemIds ?? []))
    return items.filter((i) => ids.has(i.id))
  }, [serviceIds, byService, items])
  const blocked = list.filter((p) => pendingBlocker(p)).length

  const patch = (key: string, p: Partial<PendingAsset>) => setList((cur) => cur.map((x) => (x.key === key ? { ...x, ...p } : x)))

  const useExisting = async (key: string, item: CatalogItem) => {
    if (serviceIds.length) {
      const current = services.filter((s) => s.catalogItemIds.includes(item.id)).map((s) => s.id)
      await catalogRepo.setServices(item.id, [...new Set([...current, ...serviceIds])])
      toast(t('catalog.bulk.linked', { code: item.code }))
    } else toast(t('catalog.bulk.discarded', { code: item.code }))
    setList((cur) => relinkSameAs(cur.filter((x) => x.key !== key)))
  }

  const importAll = async () => {
    if (blocked || !list.length) return
    setBusy(true)
    let done = 0
    try {
      for (const p of list) {
        const imageFileId = p.file ? await saveFile(p.file, 'catalog', p.file.name) : undefined
        await catalogRepo.create({ name: p.name.trim(), assetType, imageFileId }, { prefix, serviceIds })
        done++
      }
      toast(t('catalog.bulk.created', { n: done }))
      onClose()
    } catch (e) {
      toast(t('catalog.bulk.partial', { n: done, error: e instanceof Error ? e.message : t('catalog.bulk.importFailed') }), 'error')
      setList((cur) => cur.slice(done))
      setBusy(false)
    }
  }

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      wide
      eyebrow={t('catalog.bulk.eyebrow')}
      title={t('catalog.page.upload')}
      footer={
        <>
          <p className="text-xs text-ink-soft mr-auto">
            {blocked ? t('catalog.bulk.toFix', { n: blocked }) : t('catalog.bulk.willCreate', { n: list.length, prefix })}
          </p>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button onClick={importAll} disabled={busy || preparing || !list.length || blocked > 0} icon={<Upload className="size-4" />}>
            {busy ? t('catalog.bulk.importing') : t('catalog.bulk.import', { n: list.length })}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <Field group label={t('catalog.bulk.presentIn')} hint={t('catalog.bulk.presentInHint')}>
            <ServicePicker key={String(open)} value={serviceIds} onChange={setServiceIds} services={services} categories={categories} />
          </Field>
          <Field label={t('catalog.cats.kind')}>
            <Select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)}>
              {(Object.keys(ASSET_TYPE_LABEL) as AssetType[]).map((ty) => (
                <option key={ty} value={ty}>
                  {ASSET_TYPE_LABEL[ty]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <ImageDropzone multiple compact onFiles={(f) => void add(f, list)} label={t('catalog.bulk.addMore')} hint={t('catalog.bulk.addMoreHint')} />
        {preparing && <p className="text-sm text-ink-soft">{t('catalog.bulk.checking')}</p>}

        <ol className="grid gap-2">
          {list.map((p, i) => (
            <li key={p.key} className="flex rounded-2xl border border-line bg-surface p-2">
              <PendingRow
                p={p}
                code={codes[i]}
                clash={nameClashes(p.name, [...inServices, ...list.map((x) => ({ id: x.key, name: x.name }))], p.key).length > 0}
                onRename={(name) => patch(p.key, { name })}
                onRemove={() => setList((cur) => relinkSameAs(cur.filter((x) => x.key !== p.key)))}
                onUseExisting={(it) => void useExisting(p.key, it)}
                onKeep={() => patch(p.key, { keepAnyway: true })}
                useLabel={serviceIds.length ? t('catalog.bulk.useAndLink') : t('catalog.bulk.useExisting')}
              />
            </li>
          ))}
        </ol>
      </div>
    </SidePanel>
  )
}

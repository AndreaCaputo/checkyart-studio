import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Trash2 } from 'lucide-react'
import { useT } from '@/i18n'
import { peekAssetCode } from '@/db/codes'
import { saveFile } from '@/db/files'
import { catalogRepo, fallbackAssetPrefix } from '@/db/repos'
import { useCodePrefixes } from '@/db/useCodePrefixes'
import { ASSET_TYPE_LABEL, type AssetType, type CatalogItem, type CatalogStatus, type Service, type ServiceCategory } from '@/db/types'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Field, Input, Select, Textarea } from '@/ui/Field'
import { useToast } from '@/ui/Toast'
import { nameClashes } from './assets'
import { ImageField } from './CoverField'
import { cleanFilename, formatPrice, isPriceInput, parsePrice } from './naming'
import { ServicePicker, SidePanel } from './parts'
import { DuplicateNotice } from './PendingAssets'
import { imageDuplicates } from './uploads'

export interface AssetDefaults {
  assetType?: AssetType
  serviceIds?: string[]
}

/** Create (asset undefined) or edit a catalog asset in a side panel. */
export function AssetPanel({
  open,
  asset,
  defaults,
  items,
  services,
  categories,
  memberIds,
  onClose,
  onOpenAsset,
}: {
  open: boolean
  asset?: CatalogItem
  defaults?: AssetDefaults
  items: CatalogItem[]
  services: Service[]
  categories: ServiceCategory[]
  /** Service ids that currently contain `asset`. */
  memberIds: string[]
  onClose: () => void
  onOpenAsset: (id: string) => void
}) {
  const { t } = useT()
  const toast = useToast()
  const [name, setName] = useState('')
  const [assetType, setAssetType] = useState<AssetType>('emote')
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [servicesTouched, setServicesTouched] = useState(false)
  const [price, setPrice] = useState('')
  const [status, setStatus] = useState<CatalogStatus>('active')
  const [description, setDescription] = useState('')
  const [notes, setNotes] = useState('')
  const [image, setImage] = useState<{ file?: File; removed: boolean }>({ removed: false })
  const [dupes, setDupes] = useState<{ list: CatalogItem[]; kept: boolean; checking: boolean }>({ list: [], kept: false, checking: false })
  const [peek, setPeek] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(asset?.name ?? '')
    setAssetType(asset?.assetType ?? defaults?.assetType ?? 'emote')
    setServiceIds(asset ? memberIds : (defaults?.serviceIds ?? []))
    setServicesTouched(false)
    setPrice(asset?.price !== undefined ? String(asset.price) : '')
    setStatus(asset?.status ?? 'active')
    setDescription(asset?.description ?? '')
    setNotes(asset?.notes ?? '')
    setImage({ removed: false })
    setDupes({ list: [], kept: false, checking: false })
    setError('')
    setBusy(false)
  }, [open, asset?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Until the user edits the field, follow the live membership (e.g. right after "Usa e collega").
  const memberKey = memberIds.join()
  useEffect(() => {
    if (open && asset && !servicesTouched) setServiceIds(memberIds)
  }, [open, asset?.id, memberKey, servicesTouched]) // eslint-disable-line react-hooks/exhaustive-deps

  const codePrefixes = useCodePrefixes()
  const byService = useMemo(() => new Map(services.map((s) => [s.id, s])), [services])
  const firstService = serviceIds.map((id) => byService.get(id)).find(Boolean)
  const prefix = firstService?.prefix ?? fallbackAssetPrefix(assetType, codePrefixes)

  useEffect(() => {
    if (!open || asset) return
    let alive = true
    void peekAssetCode(prefix).then((p) => alive && setPeek(p))
    return () => {
      alive = false
    }
  }, [open, asset, prefix])

  // Same name already inside one of the chosen services?
  const clashes = useMemo(() => {
    const inServices = new Set(serviceIds.flatMap((id) => byService.get(id)?.catalogItemIds ?? []))
    return nameClashes(
      name,
      items.filter((i) => inServices.has(i.id)),
      asset?.id,
    )
  }, [name, serviceIds, byService, items, asset?.id])

  const pickImage = async (file: File) => {
    setImage({ file, removed: false })
    if (!name.trim()) setName(cleanFilename(file.name))
    setDupes({ list: [], kept: false, checking: true })
    try {
      const { duplicates } = await imageDuplicates(file, asset?.id)
      setDupes({ list: duplicates, kept: false, checking: false })
    } catch {
      setDupes({ list: [], kept: false, checking: false })
    }
  }

  /** Use the existing asset instead of creating a duplicate: link it to the chosen services. */
  const useExisting = async (item: CatalogItem) => {
    try {
      if (!asset && serviceIds.length) {
        const current = services.filter((s) => s.catalogItemIds.includes(item.id)).map((s) => s.id)
        await catalogRepo.setServices(item.id, [...new Set([...current, ...serviceIds])])
        toast(t('catalog.asset.linkedNoDup', { code: item.code }))
      }
      onOpenAsset(item.id)
    } catch (e) {
      toast(e instanceof Error ? e.message : t('catalog.services.opFailed'), 'error')
    }
  }

  const save = async () => {
    if (!name.trim()) return setError(t('catalog.asset.nameRequired'))
    if (!isPriceInput(price)) return setError(t('catalog.asset.badPrice'))
    if (dupes.checking) return setError(t('catalog.asset.checkingImage'))
    if (dupes.list.length && !dupes.kept)
      return setError(t('catalog.asset.imageInCatalog'))
    setError('')
    setBusy(true)
    try {
      const data = { name: name.trim(), assetType, price: parsePrice(price), status, description: description.trim(), notes: notes.trim() }
      if (asset) {
        await catalogRepo.update(asset.id, data)
        if (image.file) await catalogRepo.replaceImage(asset.id, await saveFile(image.file, 'catalog', image.file.name))
        else if (image.removed && asset.imageFileId) await catalogRepo.replaceImage(asset.id, undefined)
        const same = serviceIds.length === memberIds.length && serviceIds.every((x) => memberIds.includes(x))
        if (!same) await catalogRepo.setServices(asset.id, serviceIds)
        toast(t('catalog.asset.updated', { code: asset.code }))
      } else {
        const imageFileId = image.file ? await saveFile(image.file, 'catalog', image.file.name) : undefined
        const rec = await catalogRepo.create({ ...data, imageFileId }, { prefix, serviceIds })
        toast(t('catalog.asset.createdToast', { code: rec.code, name: rec.name }))
      }
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('catalog.asset.saveFailed'))
      setBusy(false)
    }
  }

  const doDelete = async () => {
    if (!asset) return
    setBusy(true)
    try {
      await catalogRepo.remove(asset.id)
      toast(t('catalog.asset.deleted', { code: asset.code }))
      setConfirmDelete(false)
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : t('catalog.asset.deleteFailed'), 'error')
      setBusy(false)
    }
  }

  const servicePrices = serviceIds.map((id) => byService.get(id)).filter((s): s is Service => !!s && s.price !== undefined)

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      wide
      eyebrow={asset ? asset.code : peek ? t('catalog.asset.eyebrowNewCode', { code: peek }) : t('catalog.asset.eyebrowNew')}
      title={asset ? asset.name : t('catalog.page.newAsset')}
      footer={
        <>
          {asset && (
            <Button variant="ghost" className="mr-auto !text-rose-ink" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)} disabled={busy}>
              {t('common.delete')}
            </Button>
          )}
          <Button variant="ghost" className={asset ? '' : 'ml-auto'} onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button onClick={save} disabled={busy} icon={<Check className="size-4" />}>
            {busy ? t('catalog.asset.saving') : asset ? t('catalog.asset.save') : t('catalog.asset.create')}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="grid gap-3 content-start">
          <ImageField
            aspect="square"
            title={t('catalog.asset.imageTitle')}
            hint={t('catalog.asset.imageHint')}
            file={image.file}
            fileId={image.removed ? undefined : asset?.imageFileId}
            onFile={(f) => void pickImage(f)}
            onRemove={() => {
              setImage({ removed: true })
              setDupes({ list: [], kept: false, checking: false })
            }}
          />
          {dupes.checking && <p className="text-xs text-ink-soft">{t('catalog.bulk.checking')}</p>}
          <DuplicateNotice
            duplicates={dupes.list}
            kept={dupes.kept}
            onUse={(it) => void useExisting(it)}
            onKeep={() => setDupes((d) => ({ ...d, kept: true }))}
            useLabel={asset ? t('catalog.asset.open') : serviceIds.length ? t('catalog.bulk.useAndLink') : t('catalog.bulk.useExisting')}
          />
        </div>

        <div className="grid gap-4 content-start">
          <Field label={t('common.name')} error={error}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('catalog.asset.namePlaceholder')} autoFocus={!asset} />
          </Field>
          {clashes.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-peach/50 px-3 py-2 text-xs font-semibold text-peach-ink">
              <AlertTriangle className="size-4 shrink-0" />
              {t('catalog.asset.clash', { name: clashes[0].name, codes: clashes.map((c) => c.code).join(', ') })}
            </p>
          )}

          <Field
            group
            label={t('catalog.bulk.presentIn')}
            hint={
              asset
                ? t('catalog.asset.servicesHintEdit')
                : t('catalog.asset.servicesHintNew', { prefix, fallback: fallbackAssetPrefix(assetType, codePrefixes) })
            }
          >
            <ServicePicker
              key={`${open}-${asset?.id ?? 'new'}`}
              value={serviceIds}
              onChange={(ids) => {
                setServicesTouched(true)
                setServiceIds(ids)
              }}
              services={services}
              categories={categories}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('catalog.cats.kind')}>
              <Select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)}>
                {(Object.keys(ASSET_TYPE_LABEL) as AssetType[]).map((ty) => (
                  <option key={ty} value={ty}>
                    {ASSET_TYPE_LABEL[ty]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('catalog.page.status')}>
              <Select value={status} onChange={(e) => setStatus(e.target.value as CatalogStatus)}>
                <option value="active">{t('catalog.page.active')}</option>
                <option value="archived">{t('catalog.page.archived')}</option>
              </Select>
            </Field>
          </div>

          <Field
            label={t('catalog.asset.priceLabel')}
            hint={
              servicePrices.length
                ? t('catalog.asset.priceHintWith', { prices: servicePrices.map((s) => `${s.name}: ${formatPrice(s.price)}`).join(', ') })
                : t('catalog.asset.priceHint')
            }
          >
            <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={t('catalog.asset.pricePlaceholder')} />
          </Field>
          <Field label={t('catalog.asset.description')}>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('catalog.asset.descriptionPlaceholder')} />
          </Field>
          <Field label={t('catalog.asset.notes')} hint={t('catalog.asset.notesHint')}>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-20" />
          </Field>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        danger
        busy={busy}
        title={t('catalog.asset.deleteTitle')}
        confirmLabel={t('catalog.services.deleteConfirm')}
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(false)}
      >
        <p>
          <b>
            {asset?.code} · {asset?.name}
          </b>{' '}
          {t('catalog.asset.deleteBody1')}
        </p>
        <p>{t('catalog.asset.deleteBody2', { code: asset?.code ?? '' })}</p>
        <p>{t('catalog.asset.deleteBody3')}</p>
      </ConfirmDialog>
    </SidePanel>
  )
}

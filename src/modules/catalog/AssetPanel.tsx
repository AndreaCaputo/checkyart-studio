import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Trash2 } from 'lucide-react'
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
        toast(`${item.code} collegato ai servizi scelti, nessun doppione creato`)
      }
      onOpenAsset(item.id)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Operazione non riuscita', 'error')
    }
  }

  const save = async () => {
    if (!name.trim()) return setError('Il nome è obbligatorio.')
    if (!isPriceInput(price)) return setError('Prezzo non valido (lascia vuoto per usare quello del servizio).')
    if (dupes.checking) return setError('Sto controllando l’immagine, riprova tra un attimo.')
    if (dupes.list.length && !dupes.kept)
      return setError('L’immagine è già nel catalogo: usa l’asset esistente oppure conferma “Crea comunque”.')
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
        toast(`${asset.code} aggiornato`)
      } else {
        const imageFileId = image.file ? await saveFile(image.file, 'catalog', image.file.name) : undefined
        const rec = await catalogRepo.create({ ...data, imageFileId }, { prefix, serviceIds })
        toast(`Creato ${rec.code} · ${rec.name}`)
      }
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Salvataggio non riuscito')
      setBusy(false)
    }
  }

  const doDelete = async () => {
    if (!asset) return
    setBusy(true)
    try {
      await catalogRepo.remove(asset.id)
      toast(`${asset.code} eliminato`)
      setConfirmDelete(false)
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Eliminazione non riuscita', 'error')
      setBusy(false)
    }
  }

  const servicePrices = serviceIds.map((id) => byService.get(id)).filter((s): s is Service => !!s && s.price !== undefined)

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      wide
      eyebrow={asset ? asset.code : peek ? `New asset · codice previsto ${peek}` : 'New asset'}
      title={asset ? asset.name : 'New Asset'}
      footer={
        <>
          {asset && (
            <Button variant="ghost" className="mr-auto !text-rose-ink" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)} disabled={busy}>
              Delete
            </Button>
          )}
          <Button variant="ghost" className={asset ? '' : 'ml-auto'} onClick={onClose} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={save} disabled={busy} icon={<Check className="size-4" />}>
            {busy ? 'Salvo…' : asset ? 'Save' : 'Create Asset'}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="grid gap-3 content-start">
          <ImageField
            aspect="square"
            title="Immagine del design"
            hint="Trascina o scegli. Sostituirla mantiene id e codice."
            file={image.file}
            fileId={image.removed ? undefined : asset?.imageFileId}
            onFile={(f) => void pickImage(f)}
            onRemove={() => {
              setImage({ removed: true })
              setDupes({ list: [], kept: false, checking: false })
            }}
          />
          {dupes.checking && <p className="text-xs text-ink-soft">Controllo duplicati…</p>}
          <DuplicateNotice
            duplicates={dupes.list}
            kept={dupes.kept}
            onUse={(it) => void useExisting(it)}
            onKeep={() => setDupes((d) => ({ ...d, kept: true }))}
            useLabel={asset ? 'Apri' : serviceIds.length ? 'Usa e collega' : 'Usa esistente'}
          />
        </div>

        <div className="grid gap-4 content-start">
          <Field label="Nome" error={error}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Eating" autoFocus={!asset} />
          </Field>
          {clashes.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-peach/50 px-3 py-2 text-xs font-semibold text-peach-ink">
              <AlertTriangle className="size-4 shrink-0" />
              Nello stesso servizio c’è già “{clashes[0].name}” ({clashes.map((c) => c.code).join(', ')}). Puoi salvare comunque.
            </p>
          )}

          <Field
            group
            label="Present in services"
            hint={
              asset
                ? 'Aggiungi o togli servizi: il codice dell’asset non cambia mai.'
                : `Il codice usa il prefisso del primo servizio scelto (${prefix}). Senza servizio: ${fallbackAssetPrefix(assetType, codePrefixes)}.`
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
            <Field label="Tipo">
              <Select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)}>
                {(Object.keys(ASSET_TYPE_LABEL) as AssetType[]).map((t) => (
                  <option key={t} value={t}>
                    {ASSET_TYPE_LABEL[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Stato">
              <Select value={status} onChange={(e) => setStatus(e.target.value as CatalogStatus)}>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </Select>
            </Field>
          </div>

          <Field
            label="Prezzo dedicato (€) · facoltativo"
            hint={
              servicePrices.length
                ? `Vuoto = prezzo del servizio (${servicePrices.map((s) => `${s.name}: ${formatPrice(s.price)}`).join(', ')}).`
                : 'Vuoto = prezzo del servizio.'
            }
          >
            <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Prezzo del servizio" />
          </Field>
          <Field label="Descrizione">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cosa rappresenta, varianti…" />
          </Field>
          <Field label="Note interne" hint="Visibili solo a te.">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-20" />
          </Field>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        danger
        busy={busy}
        title="Eliminare questo asset?"
        confirmLabel="Elimina definitivamente"
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(false)}
      >
        <p>
          <b>
            {asset?.code} · {asset?.name}
          </b>{' '}
          verrà tolto dal catalogo e da tutti i servizi.
        </p>
        <p>Le commissioni esistenti mantengono nome e codice. Il codice {asset?.code} non verrà mai riutilizzato.</p>
        <p>Se vuoi solo nasconderlo, imposta lo stato su Archived.</p>
      </ConfirmDialog>
    </SidePanel>
  )
}

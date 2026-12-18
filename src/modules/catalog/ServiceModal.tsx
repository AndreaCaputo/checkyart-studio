import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Check, ImageOff, X } from 'lucide-react'
import { db } from '@/db/db'
import { servicesRepo } from '@/db/repos'
import { saveFile } from '@/db/files'
import { CATEGORY_LABEL, type CatalogItem, type Category, type Service } from '@/db/types'
import { Button } from '@/ui/Button'
import { Field, Input, Select, Textarea } from '@/ui/Field'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { Modal } from '@/ui/Modal'
import { Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { useBlobUrl, useFileUrl } from '@/ui/useFileUrl'
import { moveItem, parsePrice, toggleId } from './helpers'

const CATS: Category[] = ['ych', 'custom', 'badge']

export function ServiceModal({
  open,
  service,
  defaultCategory,
  onClose,
}: {
  open: boolean
  service?: Service
  defaultCategory: Category
  onClose: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [category, setCategory] = useState<Category>(defaultCategory)
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [ids, setIds] = useState<string[]>([])
  const [cover, setCover] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setName(service?.name ?? '')
    setCategory(service?.category ?? defaultCategory)
    setDescription(service?.description ?? '')
    setPrice(service?.price !== undefined ? String(service.price) : '')
    setIds(service?.catalogItemIds ?? [])
    setCover(undefined)
    setError('')
    setBusy(false)
  }, [open, service, defaultCategory])

  const items = useLiveQuery(() => db.catalogItems.toArray(), [], [] as CatalogItem[])
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  // Active items of this category, plus already-linked ones (even if archived) so they stay visible.
  const pickable = useMemo(
    () => items.filter((i) => i.category === category && (i.status === 'active' || ids.includes(i.id))).sort((a, b) => a.code.localeCompare(b.code)),
    [items, category, ids],
  )

  const newUrl = useBlobUrl(cover)
  const oldUrl = useFileUrl(service?.coverFileId)
  const coverUrl = newUrl ?? oldUrl

  const changeCategory = (c: Category) => {
    setCategory(c)
    setIds((cur) => cur.filter((id) => byId.get(id)?.category === c))
  }

  const save = async () => {
    if (!name.trim()) return setError('Il nome è obbligatorio.')
    if (price.trim() && parsePrice(price) === undefined) return setError('Prezzo non valido.')
    setBusy(true)
    try {
      const coverFileId = cover ? await saveFile(cover, 'catalog', cover.name) : service?.coverFileId
      const data = { name: name.trim(), category, description: description.trim(), price: parsePrice(price), catalogItemIds: ids, coverFileId }
      if (service) {
        await servicesRepo.update(service.id, data)
        toast('Servizio aggiornato')
      } else {
        const s = await servicesRepo.create(data)
        toast(`Creato ${s.code}`)
      }
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore nel salvataggio')
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={service ? `Edit ${service.code}` : 'New Service'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? 'Salvo…' : service ? 'Salva' : 'Crea servizio'}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid gap-4 content-start">
          <Field label="Nome" error={error}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. YCH — Summer Emotes" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria">
              <Select value={category} onChange={(e) => changeCategory(e.target.value as Category)}>
                {CATS.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Prezzo per asset (€)" hint="Indicativo, facoltativo">
              <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
            </Field>
          </div>
          <Field label="Descrizione">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <div className="grid grid-cols-[6rem_1fr] gap-3 items-center">
            <div className="size-24 rounded-2xl bg-lavender-light grid place-items-center overflow-hidden">
              {coverUrl ? <img src={coverUrl} alt="" className="size-full object-cover" /> : <ImageOff className="size-6 text-soft-purple" />}
            </div>
            <ImageDropzone compact onFiles={([f]) => setCover(f)} label="Immagine di copertina (facoltativa)" hint="" />
          </div>
        </div>

        <div className="grid gap-4 content-start">
          <div>
            <p className="text-sm font-semibold mb-1.5">
              Design collegati <span className="text-ink-soft font-normal">— {CATEGORY_LABEL[category]} attivi</span>
            </p>
            {pickable.length === 0 ? (
              <p className="text-sm text-ink-soft rounded-2xl bg-canvas p-4">Nessun asset attivo in questa categoria: aggiungine dal catalogo.</p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto rounded-2xl bg-canvas p-2">
                {pickable.map((i) => {
                  const on = ids.includes(i.id)
                  return (
                    <button
                      type="button"
                      key={i.id}
                      onClick={() => setIds((cur) => toggleId(cur, i.id))}
                      aria-pressed={on}
                      title={`${i.code} · ${i.name}`}
                      className={`relative rounded-xl p-1 text-left border-2 transition-colors ${on ? 'border-deep-purple bg-lavender-light' : 'border-transparent bg-white hover:border-soft-purple'}`}
                    >
                      <Thumb fileId={i.imageFileId} alt={i.name} className="aspect-square w-full" />
                      <span className="block truncate text-[11px] font-semibold mt-1 px-0.5">{i.code}</span>
                      {on && (
                        <span className="absolute top-1.5 right-1.5 grid place-items-center size-5 rounded-full bg-deep-purple text-white">
                          <Check className="size-3" />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <div>
            <p className="text-sm font-semibold mb-1.5">Ordine ({ids.length})</p>
            {ids.length === 0 ? (
              <p className="text-xs text-ink-soft">Seleziona i design sopra: potrai riordinarli qui.</p>
            ) : (
              <ol className="grid gap-1.5">
                {ids.map((id, idx) => {
                  const it = byId.get(id)
                  return (
                    <li key={id} className="flex items-center gap-2 rounded-xl border border-line bg-white p-1.5">
                      <span className="w-5 text-center text-xs text-ink-soft tabular-nums">{idx + 1}</span>
                      <Thumb fileId={it?.imageFileId} className="size-10" />
                      <span className="flex-1 min-w-0 text-sm">
                        <b>{it?.code ?? '?'}</b> <span className="text-ink-soft truncate">{it?.name}</span>
                      </span>
                      <Button size="sm" variant="ghost" aria-label="Su" disabled={idx === 0} onClick={() => setIds((c) => moveItem(c, idx, -1))} icon={<ArrowUp className="size-4" />} />
                      <Button size="sm" variant="ghost" aria-label="Giù" disabled={idx === ids.length - 1} onClick={() => setIds((c) => moveItem(c, idx, 1))} icon={<ArrowDown className="size-4" />} />
                      <Button size="sm" variant="ghost" aria-label="Rimuovi" onClick={() => setIds((c) => c.filter((x) => x !== id))} icon={<X className="size-4" />} />
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}

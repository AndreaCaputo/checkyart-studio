import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, ImageOff } from 'lucide-react'
import { db } from '@/db/db'
import { catalogRepo } from '@/db/repos'
import { saveFile } from '@/db/files'
import { CATEGORY_LABEL, type CatalogItem, type Category } from '@/db/types'
import { Button } from '@/ui/Button'
import { Field, Input, Select, Textarea } from '@/ui/Field'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { Modal } from '@/ui/Modal'
import { Tag } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { useBlobUrl, useFileUrl } from '@/ui/useFileUrl'
import { cleanFilename, parsePrice, parseTags } from './helpers'

const CATS: Category[] = ['ych', 'custom', 'badge']

/** Add (item undefined) or edit a catalog item. */
export function ItemModal({
  open,
  item,
  defaultCategory,
  onClose,
  onArchiveToggle,
}: {
  open: boolean
  item?: CatalogItem
  defaultCategory: Category
  onClose: () => void
  onArchiveToggle?: (item: CatalogItem) => void
}) {
  const toast = useToast()
  const [file, setFile] = useState<File>()
  const [name, setName] = useState('')
  const [category, setCategory] = useState<Category>(defaultCategory)
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [tags, setTags] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setFile(undefined)
    setError('')
    setBusy(false)
    setName(item?.name ?? '')
    setCategory(item?.category ?? defaultCategory)
    setDescription(item?.description ?? '')
    setPrice(item?.price !== undefined ? String(item.price) : '')
    setTags(item?.tags.join(', ') ?? '')
  }, [open, item, defaultCategory])

  const newUrl = useBlobUrl(file)
  const oldUrl = useFileUrl(item?.imageFileId)
  const preview = newUrl ?? oldUrl

  const services = useLiveQuery(
    () => (item ? db.services.toArray().then((all) => all.filter((s) => s.catalogItemIds.includes(item.id))) : []),
    [item?.id],
    [],
  )

  const save = async () => {
    if (!name.trim()) return setError('Il nome è obbligatorio.')
    if (price.trim() && parsePrice(price) === undefined) return setError('Prezzo non valido.')
    setBusy(true)
    try {
      const imageFileId = file ? await saveFile(file, 'catalog', file.name) : item?.imageFileId
      const data = {
        name: name.trim(),
        description: description.trim(),
        price: parsePrice(price),
        tags: parseTags(tags),
        imageFileId,
      }
      if (item) {
        await catalogRepo.update(item.id, data)
        toast('Asset aggiornato')
      } else {
        const c = await catalogRepo.create({ ...data, category })
        toast(`Creato ${c.code}`)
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
      size="lg"
      title={item ? `Edit ${item.code}` : 'Add Catalog Asset'}
      footer={
        <>
          {item && onArchiveToggle && (
            <Button
              variant="ghost"
              className="mr-auto"
              icon={item.status === 'active' ? <Archive className="size-4" /> : <ArchiveRestore className="size-4" />}
              onClick={() => onArchiveToggle(item)}
            >
              {item.status === 'active' ? 'Archive' : 'Restore'}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? 'Salvo…' : item ? 'Salva' : 'Aggiungi'}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
        <div className="grid gap-3 content-start">
          <div className="aspect-square rounded-3xl bg-lavender-light grid place-items-center overflow-hidden">
            {preview ? (
              <img src={preview} alt="" className="size-full object-contain p-2" />
            ) : (
              <ImageOff className="size-10 text-soft-purple" />
            )}
          </div>
          <ImageDropzone
            compact
            onFiles={([f]) => {
              setFile(f)
              if (!name.trim()) setName(cleanFilename(f.name))
            }}
            label={preview ? 'Sostituisci immagine' : 'Trascina o scegli immagine'}
            hint=""
          />
        </div>
        <div className="grid gap-4 content-start">
          <Field label="Nome" error={error}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Happy Cat" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria" hint={item ? 'Il codice resta invariato' : 'Il codice viene generato in automatico'}>
              <Select value={category} disabled={!!item} onChange={(e) => setCategory(e.target.value as Category)}>
                {CATS.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Prezzo indicativo (€)" hint="Facoltativo">
              <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
            </Field>
          </div>
          <Field label="Tag" hint="Separati da virgola">
            <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="cute, summer, cat" />
          </Field>
          <Field label="Descrizione">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {item && (
            <div className="text-sm">
              <p className="font-semibold mb-1.5">Presente nei servizi</p>
              {services.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {services.map((s) => (
                    <Tag key={s.id} tone="peach">
                      {s.name}
                    </Tag>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-ink-soft">Nessun servizio usa ancora questo design.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

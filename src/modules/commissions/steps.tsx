import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Check, Copy, ImagePlus, Library, Plus, Save, Trash2, UserPlus, X } from 'lucide-react'
import { db } from '@/db/db'
import { saveFile, deleteFiles } from '@/db/files'
import { newPaletteColor, palettesRepo } from '@/db/repos'
import {
  CATEGORY_LABEL,
  PLATFORM_LABEL,
  PLATFORMS,
  type CatalogItem,
  type Category,
  type Client,
  type OrderItem,
  type PaletteColor,
} from '@/db/types'
import { Button } from '@/ui/Button'
import { Combobox } from '@/ui/Combobox'
import { Checkbox, Field, Input, inputClass, Textarea } from '@/ui/Field'
import { ImageDropzone } from '@/ui/ImageDropzone'
import { Modal } from '@/ui/Modal'
import { EmptyState, Swatch, Tag, Thumb } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { formatDate } from '@/lib/download'
import { ClientFormModal } from '@/modules/clients/ClientFormModal'
import {
  defaultTierLabel,
  moveItem,
  normalizeHex,
  renumberFreeItems,
  resizeCustomItems,
  toggleCatalogItem,
  togglePlatform,
  uid,
} from './logic'
import type { OrderForm } from './useOrderDraft'

type Update = (patch: Partial<OrderForm> | ((f: OrderForm) => Partial<OrderForm>)) => void
interface StepProps {
  form: OrderForm
  update: Update
}

export function StepCard({
  n,
  title,
  hint,
  children,
  id,
}: {
  n: number
  title: string
  hint?: string
  children: React.ReactNode
  id?: string
}) {
  return (
    <section id={id} className="card p-5 sm:p-6 scroll-mt-24">
      <div className="flex items-baseline gap-3 mb-5">
        <span className="font-display text-3xl font-semibold text-soft-purple tabular-nums leading-none">
          {String(n).padStart(2, '0')}
        </span>
        <div>
          <h2 className="text-xl font-semibold">{title}</h2>
          {hint && <p className="text-sm text-ink-soft mt-0.5">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

/* ---------------- STEP 1 — Client ---------------- */

export function StepClient({ form, update }: StepProps) {
  const clients = useLiveQuery(() => db.clients.orderBy('createdAt').reverse().toArray(), [])
  const [creating, setCreating] = useState(false)
  const options = (clients ?? [])
    .filter((c) => !c.archived || c.id === form.clientId)
    .map((c) => ({
      value: c.id,
      label: `#${c.code} · ${c.displayName}`,
      keywords: `${c.username} ${c.discord ?? ''} ${c.email ?? ''}`,
    }))

  return (
    <StepCard n={1} title="Client" hint="Cerca per nome, username o codice.">
      <Combobox
        value={form.clientId || undefined}
        onChange={(v) => (v === '__new' ? setCreating(true) : update({ clientId: v }))}
        options={options}
        pinned={[
          {
            value: '__new',
            label: 'New Client',
            render: (
              <span className="flex items-center gap-2 font-semibold text-deep-purple">
                <UserPlus className="size-4" /> New Client
              </span>
            ),
          },
        ]}
        placeholder="Seleziona o crea un cliente…"
      />
      <ClientFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(c: Client) => {
          setCreating(false)
          update({ clientId: c.id })
        }}
      />
    </StepCard>
  )
}

/* ---------------- STEP 2 — Service category ---------------- */

const CATEGORIES: Category[] = ['ych', 'custom', 'badge']
const CATEGORY_TONE: Record<Category, string> = {
  ych: 'from-lavender to-lavender-light',
  custom: 'from-peach to-butter/60',
  badge: 'from-sky to-mint/60',
}

export function StepCategory({ form, update }: StepProps) {
  const services = useLiveQuery(
    () => db.services.where('category').equals(form.category).filter((s) => s.status === 'active').toArray(),
    [form.category],
  )

  const setCategory = (category: Category) => {
    if (category === form.category) return
    update({ category, serviceId: undefined, items: [] })
  }

  return (
    <StepCard n={2} title="Service Category" hint="Cambiare categoria azzera gli asset selezionati.">
      <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-5">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={form.category === c}
            className={`rounded-2xl p-3 sm:p-4 text-left border-2 transition-all bg-gradient-to-br ${CATEGORY_TONE[c]} ${
              form.category === c ? 'border-deep-purple shadow-md' : 'border-transparent opacity-70 hover:opacity-100'
            }`}
          >
            <span className="block text-[11px] font-bold uppercase tracking-widest text-ink-soft">Category</span>
            <span className="block font-display text-base sm:text-lg font-semibold uppercase">{CATEGORY_LABEL[c]}</span>
          </button>
        ))}
      </div>

      {services && services.length > 0 ? (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {services.map((s) => {
            const sel = form.serviceId === s.id
            return (
              <button
                key={s.id}
                type="button"
                onClick={() =>
                  update((f) => ({
                    serviceId: sel ? undefined : s.id,
                    items: f.category === 'custom' ? f.items : [],
                  }))
                }
                className={`flex gap-3 items-center text-left rounded-2xl border-2 p-3 transition-colors ${
                  sel ? 'border-deep-purple bg-lavender-light' : 'border-line bg-white hover:border-soft-purple'
                }`}
              >
                <Thumb fileId={s.coverFileId} className="size-14" fit="cover" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold truncate">{s.name}</span>
                  <span className="block text-xs text-ink-soft line-clamp-2">{s.description || `${s.catalogItemIds.length} design`}</span>
                  {s.price !== undefined && <span className="block text-xs font-semibold text-deep-purple mt-0.5">€{s.price} / asset</span>}
                </span>
                {sel && <Check className="size-5 text-deep-purple shrink-0" />}
              </button>
            )
          })}
        </div>
      ) : (
        <p className="text-sm text-ink-soft bg-canvas rounded-xl p-4">
          Nessun servizio attivo in questa categoria.{' '}
          <a href="#/catalog/services" className="font-semibold text-deep-purple underline">
            Crea un servizio nel Catalog
          </a>
          {form.category !== 'ych' && ' — oppure prosegui senza servizio.'}
        </p>
      )}
    </StepCard>
  )
}

/* ---------------- STEP 3 — Assets ---------------- */

export function StepAssets({ form, update, allowDuplicates, setAllowDuplicates }: StepProps & {
  allowDuplicates: boolean
  setAllowDuplicates: (v: boolean) => void
}) {
  if (form.category === 'custom') return <CustomAssets form={form} update={update} />
  return (
    <CatalogAssets form={form} update={update} allowDuplicates={allowDuplicates} setAllowDuplicates={setAllowDuplicates} />
  )
}

function CatalogAssets({ form, update, allowDuplicates, setAllowDuplicates }: StepProps & {
  allowDuplicates: boolean
  setAllowDuplicates: (v: boolean) => void
}) {
  const [showAll, setShowAll] = useState(false)
  const service = useLiveQuery(() => (form.serviceId ? db.services.get(form.serviceId) : undefined), [form.serviceId])
  const all = useLiveQuery(
    () => db.catalogItems.where('category').equals(form.category).filter((c) => c.status === 'active').toArray(),
    [form.category],
  )
  const designs = useMemo(() => {
    if (!all) return []
    if (!service || showAll) return all
    const byId = new Map(all.map((c) => [c.id, c]))
    return service.catalogItemIds.map((id) => byId.get(id)).filter((c): c is CatalogItem => !!c)
  }, [all, service, showAll])

  const count = (id: string) => form.items.filter((i) => i.catalogItemId === id).length
  const isBadge = form.category === 'badge'

  return (
    <StepCard
      n={3}
      title={isBadge ? 'Badges & progression' : 'Asset Selection'}
      hint={service && !showAll ? `Design del servizio "${service.name}". Tocca per selezionare.` : 'Tocca un design per selezionarlo.'}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-4 text-sm">
        {service && (
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-deep-purple" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            Mostra tutti i design {CATEGORY_LABEL[form.category]}
          </label>
        )}
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-deep-purple" checked={allowDuplicates} onChange={(e) => setAllowDuplicates(e.target.checked)} />
          Consenti lo stesso design più volte
        </label>
      </div>

      {designs.length === 0 ? (
        <EmptyState
          icon={ImagePlus}
          title="Nessun design disponibile"
          description={`Aggiungi design ${CATEGORY_LABEL[form.category]} al catalogo${service ? ' e collegali al servizio' : ''}.`}
          action={
            <a href={`#/catalog?new=1&category=${form.category}`} className="text-sm font-semibold text-deep-purple underline">
              Add Catalog Asset
            </a>
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {designs.map((c) => {
            const n = count(c.id)
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={n > 0}
                onClick={() =>
                  update((f) => ({ items: toggleCatalogItem(f.items, c, { allowDuplicates, category: f.category }) }))
                }
                className={`relative text-left rounded-2xl border-2 p-2 transition-all ${
                  n ? 'border-deep-purple bg-lavender-light shadow-md' : 'border-line bg-white hover:border-soft-purple'
                }`}
              >
                <Thumb fileId={c.imageFileId} className="w-full aspect-square" />
                <span className="block px-1 pt-2">
                  <span className="block font-mono text-[11px] text-deep-purple font-semibold">{c.code}</span>
                  <span className="block text-sm font-semibold truncate">{c.name}</span>
                </span>
                {n > 0 && (
                  <span className="absolute top-3 right-3 grid place-items-center min-w-7 h-7 px-1.5 rounded-full bg-deep-purple text-white text-xs font-bold">
                    {n > 1 ? `×${n}` : <Check className="size-4" />}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {isBadge && <BadgeProgression form={form} update={update} />}
    </StepCard>
  )
}

function BadgeProgression({ form, update }: StepProps) {
  const set = (i: number, patch: Partial<OrderItem>) =>
    update((f) => ({ items: f.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }))
  return (
    <div className="mt-6">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold">Progressione badge</h3>
        <Button
          size="sm"
          variant="secondary"
          icon={<Plus className="size-4" />}
          onClick={() =>
            update((f) => ({
              items: renumberFreeItems(
                [...f.items, { id: uid(), code: '', name: 'Badge', notes: '', tier: defaultTierLabel(f.items.length), variant: '' }],
                'badge',
              ),
            }))
          }
        >
          Badge senza catalogo
        </Button>
      </div>
      {form.items.length === 0 ? (
        <p className="text-sm text-ink-soft">Seleziona i badge sopra: compariranno qui in ordine di progressione.</p>
      ) : (
        <ol className="grid gap-2">
          {form.items.map((it, i) => (
            <li key={it.id} className="grid grid-cols-[auto_1fr_auto] sm:grid-cols-[auto_1fr_1fr_1fr_auto] gap-2 items-center bg-canvas rounded-2xl p-2">
              <span className="font-mono text-xs font-semibold text-deep-purple w-14 text-center">{it.code}</span>
              <Input aria-label="Nome" value={it.name} onChange={(e) => set(i, { name: e.target.value })} />
              <Input aria-label="Tier" placeholder="Tier (es. 1 mese)" value={it.tier ?? ''} onChange={(e) => set(i, { tier: e.target.value })} className="max-sm:col-start-2" />
              <Input aria-label="Variante" placeholder="Variante" value={it.variant ?? ''} onChange={(e) => set(i, { variant: e.target.value })} className="max-sm:col-start-2" />
              <span className="flex gap-1 max-sm:row-start-1 max-sm:col-start-3">
                <IconBtn label="Su" onClick={() => update((f) => ({ items: moveItem(f.items, i, i - 1) }))}><ArrowUp className="size-4" /></IconBtn>
                <IconBtn label="Giù" onClick={() => update((f) => ({ items: moveItem(f.items, i, i + 1) }))}><ArrowDown className="size-4" /></IconBtn>
                <IconBtn label="Rimuovi" onClick={() => update((f) => ({ items: renumberFreeItems(f.items.filter((_, j) => j !== i), 'badge') }))}><X className="size-4" /></IconBtn>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid place-items-center size-10 rounded-full text-ink-soft hover:bg-lavender-light hover:text-deep-purple">
      {children}
    </button>
  )
}

function CustomAssets({ form, update }: StepProps) {
  const set = (i: number, patch: Partial<OrderItem>) =>
    update((f) => ({ items: f.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }))
  return (
    <StepCard n={3} title="Custom Emotes" hint="Indica quante emote e il nome di ogni espressione.">
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <Field label="Numero di emote" className="w-40">
          <Input type="number" min={0} max={200} value={form.items.length} onChange={(e) => update((f) => ({ items: resizeCustomItems(f.items, Number(e.target.value)) }))} />
        </Field>
        <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => update((f) => ({ items: resizeCustomItems(f.items, f.items.length + 1) }))}>
          Aggiungi espressione
        </Button>
      </div>
      {form.items.length === 0 ? (
        <p className="text-sm text-ink-soft">Nessuna espressione ancora.</p>
      ) : (
        <ol className="grid gap-2">
          {form.items.map((it, i) => (
            <li key={it.id} className="grid grid-cols-[auto_1fr_auto] sm:grid-cols-[auto_1fr_1.4fr_auto] gap-2 items-center bg-canvas rounded-2xl p-2">
              <span className="font-mono text-xs font-semibold text-deep-purple w-10 text-center">{it.code}</span>
              <Input aria-label={`Espressione ${i + 1}`} placeholder="Espressione (es. Eating)" value={it.name} onChange={(e) => set(i, { name: e.target.value })} />
              <Input aria-label="Note" placeholder="Note per questa emote" value={it.notes} onChange={(e) => set(i, { notes: e.target.value })} className="max-sm:col-start-2 max-sm:row-start-2" />
              <span className="flex max-sm:row-start-1 max-sm:col-start-3">
                <IconBtn label="Su" onClick={() => update((f) => ({ items: renumberFreeItems(moveItem(f.items, i, i - 1), 'custom') }))}><ArrowUp className="size-4" /></IconBtn>
                <IconBtn label="Rimuovi" onClick={() => update((f) => ({ items: renumberFreeItems(f.items.filter((_, j) => j !== i), 'custom') }))}><Trash2 className="size-4" /></IconBtn>
              </span>
            </li>
          ))}
        </ol>
      )}
    </StepCard>
  )
}

/* ---------------- STEP 4 — Platforms ---------------- */

const PLATFORM_HINT = {
  twitch: 'Emote 112/56/28 px, badge 72/36/18 px',
  discord: 'Emoji server',
  youtube: 'Emoji e badge membri',
}

export function StepPlatforms({ form, update }: StepProps) {
  return (
    <StepCard n={4} title="Platform Selection" hint="Determinano i formati di esportazione: nessun formato non richiesto verrà generato.">
      <div className="grid sm:grid-cols-3 gap-3">
        {PLATFORMS.map((p) => (
          <Checkbox
            key={p}
            label={PLATFORM_LABEL[p]}
            description={PLATFORM_HINT[p]}
            checked={form.platforms.includes(p)}
            onChange={() => update((f) => ({ platforms: togglePlatform(f.platforms, p) }))}
          />
        ))}
      </div>
    </StepCard>
  )
}

/* ---------------- STEP 5 — References & colors ---------------- */

export function StepReferences({ form, update, orderId }: StepProps & { orderId?: string }) {
  const toast = useToast()
  const [importOpen, setImportOpen] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)

  const setColor = (i: number, patch: Partial<PaletteColor>) =>
    update((f) => ({ palette: f.palette.map((c, j) => (j === i ? { ...c, ...patch } : c)) }))

  async function addRefs(files: File[]) {
    const ids: string[] = []
    for (const f of files) ids.push(await saveFile(f, 'reference', f.name))
    update((f) => ({ referenceFileIds: [...f.referenceFileIds, ...ids] }))
    toast(`${ids.length} reference aggiunte.`)
  }

  async function removeRef(id: string) {
    update((f) => ({ referenceFileIds: f.referenceFileIds.filter((x) => x !== id) }))
    await deleteFiles([id])
  }

  return (
    <StepCard n={5} title="Character References & Colors" hint="Palette HEX e immagini di riferimento del personaggio.">
      <div className="grid lg:grid-cols-2 gap-6">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-semibold">Palette</h3>
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="ghost" icon={<Copy className="size-4" />} onClick={() => setImportOpen(true)} disabled={!form.clientId}>
                Da ordine precedente
              </Button>
              <Button size="sm" variant="ghost" icon={<Library className="size-4" />} onClick={() => setLibraryOpen(true)}>
                Libreria
              </Button>
              <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => update((f) => ({ palette: [...f.palette, newPaletteColor()] }))}>
                Colore
              </Button>
            </div>
          </div>
          {form.palette.length === 0 ? (
            <p className="text-sm text-ink-soft bg-canvas rounded-xl p-4">Nessun colore. Aggiungine uno o importa la palette da un ordine precedente del cliente.</p>
          ) : (
            <ul className="grid gap-2">
              {form.palette.map((c, i) => (
                <PaletteRow key={c.id} color={c} onChange={(p) => setColor(i, p)} onRemove={() => update((f) => ({ palette: f.palette.filter((_, j) => j !== i) }))} />
              ))}
            </ul>
          )}
          {form.palette.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="mt-2"
              icon={<Save className="size-4" />}
              onClick={async () => {
                const client = form.clientId ? await db.clients.get(form.clientId) : undefined
                await palettesRepo.create({ name: `${client?.displayName ?? 'Palette'} ${new Date().toLocaleDateString('it-IT')}`, clientId: form.clientId || undefined, colors: form.palette })
                toast('Palette salvata in libreria.')
              }}
            >
              Salva in libreria
            </Button>
          )}
        </div>

        <div>
          <h3 className="font-semibold mb-3">Reference del personaggio</h3>
          <ImageDropzone multiple compact onFiles={addRefs} label="Trascina le reference o clicca" />
          {form.referenceFileIds.length > 0 && (
            <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-3">
              {form.referenceFileIds.map((id) => (
                <li key={id} className="relative group">
                  <Thumb fileId={id} className="w-full aspect-square" fit="cover" />
                  <button type="button" aria-label="Rimuovi reference" onClick={() => removeRef(id)} className="absolute top-1.5 right-1.5 grid place-items-center size-8 rounded-full bg-white/90 text-rose-ink shadow">
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Field label="Note sulla commissione" className="mt-6">
        <Textarea value={form.notes} onChange={(e) => update({ notes: e.target.value })} placeholder="Dettagli sul personaggio, accessori, richieste particolari…" />
      </Field>

      <ImportPaletteModal
        open={importOpen}
        clientId={form.clientId}
        excludeOrderId={orderId}
        onClose={() => setImportOpen(false)}
        onImport={(colors, mode) => {
          update((f) => ({ palette: mode === 'replace' ? colors : [...f.palette, ...colors] }))
          setImportOpen(false)
          toast(`${colors.length} colori importati.`)
        }}
      />
      <LibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onImport={(colors) => {
          update((f) => ({ palette: [...f.palette, ...colors] }))
          setLibraryOpen(false)
          toast(`${colors.length} colori aggiunti.`)
        }}
      />
    </StepCard>
  )
}

function PaletteRow({ color, onChange, onRemove }: { color: PaletteColor; onChange: (p: Partial<PaletteColor>) => void; onRemove: () => void }) {
  const [hexText, setHexText] = useState(color.hex)
  const valid = normalizeHex(hexText) !== null
  return (
    <li className="grid grid-cols-[auto_6.5rem_1fr_auto] gap-2 items-center bg-canvas rounded-2xl p-2">
      <label className="relative size-11 rounded-xl overflow-hidden border border-ink/10 cursor-pointer" style={{ background: color.hex }}>
        <input
          type="color"
          aria-label="Scegli colore"
          value={color.hex}
          onChange={(e) => {
            const h = e.target.value.toUpperCase()
            setHexText(h)
            onChange({ hex: h })
          }}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
      </label>
      <input
        aria-label="HEX"
        value={hexText}
        onChange={(e) => {
          setHexText(e.target.value)
          const n = normalizeHex(e.target.value)
          if (n) onChange({ hex: n })
        }}
        onBlur={() => setHexText(color.hex)}
        className={`${inputClass} h-11 font-mono uppercase ${valid ? '' : 'border-rose'}`}
      />
      <input aria-label="Nome colore" placeholder="Nome (es. Capelli)" value={color.name} onChange={(e) => onChange({ name: e.target.value })} className={`${inputClass} h-11`} />
      <button type="button" aria-label="Rimuovi colore" onClick={onRemove} className="grid place-items-center size-10 rounded-full text-ink-soft hover:bg-rose hover:text-rose-ink">
        <Trash2 className="size-4" />
      </button>
      <input aria-label="Note colore" placeholder="Note" value={color.notes} onChange={(e) => onChange({ notes: e.target.value })} className={`${inputClass} h-9 col-start-2 col-span-2 text-xs`} />
    </li>
  )
}

function ImportPaletteModal({
  open,
  clientId,
  excludeOrderId,
  onClose,
  onImport,
}: {
  open: boolean
  clientId: string
  excludeOrderId?: string
  onClose: () => void
  onImport: (colors: PaletteColor[], mode: 'add' | 'replace') => void
}) {
  const orders = useLiveQuery(
    async () =>
      clientId
        ? (await db.orders.where('clientId').equals(clientId).reverse().sortBy('createdAt')).filter(
            (o) => o.id !== excludeOrderId && o.palette.length > 0,
          )
        : [],
    [clientId, excludeOrderId],
  )
  const fresh = (cs: PaletteColor[]) => cs.map((c) => ({ ...c, id: uid() }))
  return (
    <Modal open={open} onClose={onClose} title="Importa palette da un ordine precedente" size="lg">
      {!orders || orders.length === 0 ? (
        <p className="text-sm text-ink-soft">Nessun ordine precedente di questo cliente con una palette salvata.</p>
      ) : (
        <ul className="grid gap-3">
          {orders.map((o) => (
            <li key={o.id} className="rounded-2xl border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <p className="font-semibold">{o.code} · {CATEGORY_LABEL[o.category]}</p>
                  <p className="text-xs text-ink-soft">{formatDate(o.createdAt)} · {o.palette.length} colori</p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => onImport(fresh(o.palette), 'add')}>Aggiungi</Button>
                  <Button size="sm" onClick={() => onImport(fresh(o.palette), 'replace')}>Sostituisci</Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {o.palette.map((c) => (
                  <span key={c.id} className="flex items-center gap-1.5 text-xs bg-canvas rounded-full pr-2.5">
                    <Swatch hex={c.hex} size="size-6" />
                    <span className="font-mono">{c.hex}</span>
                    {c.name && <span className="text-ink-soft">{c.name}</span>}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

function LibraryModal({ open, onClose, onImport }: { open: boolean; onClose: () => void; onImport: (colors: PaletteColor[]) => void }) {
  const palettes = useLiveQuery(() => db.palettes.orderBy('createdAt').reverse().toArray(), [])
  return (
    <Modal open={open} onClose={onClose} title="Libreria palette" size="lg">
      {!palettes || palettes.length === 0 ? (
        <p className="text-sm text-ink-soft">La libreria è vuota. Salva una palette con "Salva in libreria" o gestiscile in Settings.</p>
      ) : (
        <ul className="grid gap-3">
          {palettes.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3">
              <span className="font-semibold flex-1 min-w-40">{p.name}</span>
              <span className="flex gap-1">{p.colors.map((c) => <Swatch key={c.id} hex={c.hex} size="size-6" />)}</span>
              <Button size="sm" onClick={() => onImport(p.colors.map((c) => ({ ...c, id: uid() })))}>Usa</Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

export { Tag }

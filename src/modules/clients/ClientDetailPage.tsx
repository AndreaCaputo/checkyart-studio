import { copyText } from '@/lib/clipboard'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, ArrowLeft, Copy, Mail, MessageCircle, Palette, Pencil, Plus, ScrollText, Trash2, UserX } from 'lucide-react'
import { db } from '@/db/db'
import { clientsRepo } from '@/db/repos'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Modal } from '@/ui/Modal'
import { Checkbox } from '@/ui/Field'
import { EmptyState, StatusPill, Swatch, Tag } from '@/ui/misc'
import { useToast } from '@/ui/Toast'
import { ClientFormModal } from './ClientFormModal'
import { ClientLinkChips } from './ClientLinks'
import { clientName, formatDate, initials } from './clientLogic'

export function ClientDetailPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [deleteInfo, setDeleteInfo] = useState<{ orders: number } | null>(null)
  const [understood, setUnderstood] = useState(false)
  const [busy, setBusy] = useState(false)

  const client = useLiveQuery(async () => (await db.clients.get(id)) ?? null, [id])
  const orders = useLiveQuery(async () => (await db.orders.where('clientId').equals(id).reverse().sortBy('createdAt')) ?? [], [id])
  const palettes = useLiveQuery(() => clientsRepo.paletteHistory(id), [id])

  if (client === undefined) return null
  if (client === null)
    return (
      <EmptyState
        icon={UserX}
        title="Cliente non trovato"
        description="Potrebbe essere stato rimosso o il link non è corretto."
        action={<Button onClick={() => nav('/clients')}>Torna ai clienti</Button>}
      />
    )

  async function copyHex(hex: string) {
    if (await copyText(hex)) toast(`${hex} copiato`, 'success')
    else toast('Copia non riuscita', 'error')
  }

  async function toggleArchive() {
    if (!client) return
    await clientsRepo.setArchived(client.id, !client.archived)
    setDeleteInfo(null)
    toast(client.archived ? 'Cliente ripristinato' : 'Cliente archiviato (lo trovi in Archived)', 'success')
  }

  async function askDelete() {
    if (!client) return
    setUnderstood(false)
    setDeleteInfo({ orders: await clientsRepo.orderCount(client.id) })
  }

  async function doDelete(withOrders: boolean) {
    if (!client) return
    setBusy(true)
    try {
      const name = clientName(client)
      await clientsRepo.remove(client.id, withOrders ? { withOrders: true } : {})
      toast(withOrders ? `Cliente ${name} e commissioni eliminati` : `Cliente ${name} eliminato`, 'success')
      nav('/clients')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Eliminazione non riuscita', 'error')
      setBusy(false)
      setDeleteInfo(null)
    }
  }

  return (
    <div className="space-y-8">
      <Link to="/clients" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-deep-purple min-h-[44px]">
        <ArrowLeft className="size-4" /> Clients
      </Link>

      <section className="card p-6 sm:p-8 flex flex-col gap-6 md:flex-row md:items-start">
        <span className="grid place-items-center size-24 shrink-0 rounded-full bg-lavender text-deep-purple font-display text-3xl font-semibold">
          {initials(clientName(client))}
        </span>
        <div className="flex-1 min-w-0">
          <p className="font-mono text-xs font-bold tracking-widest text-ink-soft">{client.code}</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight break-words">{clientName(client)}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {client.archived && <Tag tone="plain">Archived</Tag>}
            <span className="text-xs text-ink-soft">Cliente dal {formatDate(client.createdAt)}</span>
          </div>
          <div className="mt-4">
            <ClientLinkChips links={client.links} />
          </div>
          <dl className="mt-4 grid gap-2 text-sm">
            {client.email && (
              <div className="flex items-center gap-2">
                <Mail className="size-4 text-soft-purple" />
                <a className="hover:text-deep-purple break-all" href={`mailto:${client.email}`}>{client.email}</a>
              </div>
            )}
            {client.discord && (
              <div className="flex items-center gap-2">
                <MessageCircle className="size-4 text-soft-purple" />
                <span className="break-all">Discord: {client.discord}</span>
              </div>
            )}
          </dl>
          {client.notes && (
            <p className="mt-4 rounded-2xl bg-butter/50 text-butter-ink px-4 py-3 text-sm whitespace-pre-wrap">{client.notes}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 md:flex-col md:items-stretch">
          <Button icon={<Plus className="size-4" />} onClick={() => nav(`/commissions/new?client=${client.id}`)}>
            New Commission
          </Button>
          <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
            Modifica
          </Button>
          {client.archived ? (
            <Button variant="ghost" icon={<ArchiveRestore className="size-4" />} onClick={() => void toggleArchive()}>
              Ripristina
            </Button>
          ) : (
            <Button variant="ghost" icon={<Archive className="size-4" />} onClick={() => void toggleArchive()}>
              Archive
            </Button>
          )}
          <Button variant="ghost" className="!text-rose-ink hover:!bg-rose/40" icon={<Trash2 className="size-4" />} onClick={() => void askDelete()}>
            Delete
          </Button>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-semibold mb-4">Commission history</h2>
        {orders && orders.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="Nessuna commissione"
            description="Le commissioni di questo cliente compariranno qui."
            action={<Button icon={<Plus className="size-4" />} onClick={() => nav(`/commissions/new?client=${client.id}`)}>New Commission</Button>}
          />
        ) : (
          <ul className="card divide-y divide-line overflow-hidden">
            {orders?.map((o) => (
              <li key={o.id}>
                <Link
                  to={`/commissions/${o.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 min-h-[56px] hover:bg-lavender-light/60"
                >
                  <span className="font-mono text-sm font-bold text-deep-purple w-24">{o.code}</span>
                  <span className="text-sm flex-1 min-w-[8rem]">{[...new Set(o.items.map((i) => i.serviceName))].join(' · ') || '—'}</span>
                  <span className="text-sm text-ink-soft">{formatDate(o.createdAt)}</span>
                  <span className="text-sm text-ink-soft tabular-nums">{o.items.length} asset</span>
                  <StatusPill status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-2xl font-semibold mb-4">Palettes</h2>
        {palettes && palettes.length === 0 ? (
          <EmptyState icon={Palette} title="Nessuna palette" description="Le palette HEX usate nelle commissioni di questo cliente appariranno qui." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {palettes?.map(({ order, colors }) => (
              <div key={order.id} className="card p-5">
                <div className="flex items-center justify-between mb-3">
                  <Link to={`/commissions/${order.id}`} className="font-mono text-sm font-bold text-deep-purple hover:underline">
                    {order.code}
                  </Link>
                  <span className="text-xs text-ink-soft">{formatDate(order.createdAt)}</span>
                </div>
                <ul className="grid gap-1">
                  {colors.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => void copyHex(c.hex)}
                        title="Copia HEX"
                        className="w-full flex items-center gap-3 rounded-xl px-2 py-1.5 min-h-[44px] text-left hover:bg-lavender-light"
                      >
                        <Swatch hex={c.hex} />
                        <span className="font-mono text-sm font-semibold">{c.hex.toUpperCase()}</span>
                        <span className="text-sm text-ink-soft flex-1 truncate">{c.name}</span>
                        <Copy className="size-4 text-soft-purple" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <ClientFormModal open={editing} client={client} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />
      <ConfirmDialog
        open={deleteInfo?.orders === 0}
        title="Eliminare il cliente?"
        confirmLabel="Elimina definitivamente"
        danger
        busy={busy}
        onConfirm={() => void doDelete(false)}
        onCancel={() => setDeleteInfo(null)}
      >
        <p>
          <b>{clientName(client)}</b> verrà eliminato per sempre, insieme alle sue palette. Non ha commissioni collegate. L’azione non si può annullare.
        </p>
        {!client.archived && <p>Se vuoi solo toglierlo dall’elenco, usa Archive: è reversibile.</p>}
      </ConfirmDialog>

      <Modal
        open={!!deleteInfo && deleteInfo.orders > 0}
        onClose={() => !busy && setDeleteInfo(null)}
        title="Questo cliente ha delle commissioni"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteInfo(null)} disabled={busy}>
              Annulla
            </Button>
            {!client.archived && (
              <Button icon={<Archive className="size-4" />} onClick={() => void toggleArchive()} disabled={busy}>
                Archivia (consigliato)
              </Button>
            )}
            <Button variant="danger" icon={<Trash2 className="size-4" />} disabled={busy || !understood} onClick={() => void doDelete(true)}>
              Elimina cliente e {deleteInfo?.orders} commissioni
            </Button>
          </>
        }
      >
        <div className="grid gap-4 text-sm">
          <p>
            <b>{clientName(client)}</b> ha <b>{deleteInfo?.orders}</b> {deleteInfo?.orders === 1 ? 'commissione collegata' : 'commissioni collegate'}.
          </p>
          <div className="rounded-2xl bg-mint/40 text-mint-ink p-3">
            <b>Archivia</b>: il cliente sparisce dall’elenco attivo, ma storico e commissioni restano intatti e potrai ripristinarlo.
          </div>
          <div className="rounded-2xl bg-rose/40 text-rose-ink p-3">
            <b>Elimina</b>: cancella per sempre cliente, palette e tutte le sue commissioni (con le immagini di riferimento). Non si può annullare.
          </div>
          <Checkbox
            label={`Ho capito: elimina anche le ${deleteInfo?.orders} commissioni`}
            checked={understood}
            onChange={setUnderstood}
          />
        </div>
      </Modal>
    </div>
  )
}

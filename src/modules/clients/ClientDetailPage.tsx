import { copyText } from '@/lib/clipboard'
import { serviceLabel } from '@/lib/serviceName'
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
import { useT } from '@/i18n'
import { ClientFormModal } from './ClientFormModal'
import { ClientLinkChips } from './ClientLinks'
import { clientName, formatDate, initials } from './clientLogic'

export function ClientDetailPage() {
  const { t, tp } = useT()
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
        title={t('clients.detail.notFoundTitle')}
        description={t('clients.detail.notFoundDescription')}
        action={<Button onClick={() => nav('/clients')}>{t('clients.detail.backToClients')}</Button>}
      />
    )

  async function copyHex(hex: string) {
    if (await copyText(hex)) toast(t('clients.toast.hexCopied', { hex }), 'success')
    else toast(t('clients.toast.copyFailed'), 'error')
  }

  async function toggleArchive() {
    if (!client) return
    await clientsRepo.setArchived(client.id, !client.archived)
    setDeleteInfo(null)
    toast(client.archived ? t('clients.toast.restored') : t('clients.toast.archived'), 'success')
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
      toast(withOrders ? t('clients.toast.deletedWithOrders', { name }) : t('clients.toast.deleted', { name }), 'success')
      nav('/clients')
    } catch (e) {
      toast(e instanceof Error ? e.message : t('clients.toast.deleteFailed'), 'error')
      setBusy(false)
      setDeleteInfo(null)
    }
  }

  return (
    <div className="space-y-8">
      <Link to="/clients" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-deep-purple min-h-[44px]">
        <ArrowLeft className="size-4" /> {t('clients.list.title')}
      </Link>

      <section className="card p-6 sm:p-8 flex flex-col gap-6 md:flex-row md:items-start">
        <span className="grid place-items-center size-24 shrink-0 rounded-full bg-lavender text-deep-purple font-display text-3xl font-semibold">
          {initials(clientName(client))}
        </span>
        <div className="flex-1 min-w-0">
          <p className="font-mono text-xs font-bold tracking-widest text-ink-soft">{client.code}</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight break-words">{clientName(client)}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {client.archived && <Tag tone="plain">{t('clients.status.archived')}</Tag>}
            <span className="text-xs text-ink-soft">{t('clients.detail.since', { date: formatDate(client.createdAt) })}</span>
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
            {t('clients.detail.newCommission')}
          </Button>
          <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
            {t('common.edit')}
          </Button>
          {client.archived ? (
            <Button variant="ghost" icon={<ArchiveRestore className="size-4" />} onClick={() => void toggleArchive()}>
              {t('clients.detail.restore')}
            </Button>
          ) : (
            <Button variant="ghost" icon={<Archive className="size-4" />} onClick={() => void toggleArchive()}>
              {t('clients.detail.archive')}
            </Button>
          )}
          <Button variant="ghost" className="!text-rose-ink hover:!bg-rose/40" icon={<Trash2 className="size-4" />} onClick={() => void askDelete()}>
            {t('clients.detail.delete')}
          </Button>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-semibold mb-4">{t('clients.detail.history')}</h2>
        {orders && orders.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title={t('clients.detail.noOrdersTitle')}
            description={t('clients.detail.noOrdersDescription')}
            action={<Button icon={<Plus className="size-4" />} onClick={() => nav(`/commissions/new?client=${client.id}`)}>{t('clients.detail.newCommission')}</Button>}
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
                  <span className="text-sm flex-1 min-w-[8rem]">{[...new Set(o.items.map((i) => serviceLabel(i.serviceName)))].join(' · ') || '—'}</span>
                  <span className="text-sm text-ink-soft">{formatDate(o.createdAt)}</span>
                  <span className="text-sm text-ink-soft tabular-nums">{o.items.length} {tp('clients.detail.assets', o.items.length)}</span>
                  <StatusPill status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-2xl font-semibold mb-4">{t('clients.detail.palettes')}</h2>
        {palettes && palettes.length === 0 ? (
          <EmptyState icon={Palette} title={t('clients.detail.noPalettesTitle')} description={t('clients.detail.noPalettesDescription')} />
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
                        title={t('clients.detail.copyHex')}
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
        title={t('clients.delete.confirmTitle')}
        confirmLabel={t('clients.delete.confirmLabel')}
        danger
        busy={busy}
        onConfirm={() => void doDelete(false)}
        onCancel={() => setDeleteInfo(null)}
      >
        <p>
          <b>{clientName(client)}</b> {t('clients.delete.emptyBody')}
        </p>
        {!client.archived && <p>{t('clients.delete.archiveHint')}</p>}
      </ConfirmDialog>

      <Modal
        open={!!deleteInfo && deleteInfo.orders > 0}
        onClose={() => !busy && setDeleteInfo(null)}
        title={t('clients.delete.hasOrdersTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteInfo(null)} disabled={busy}>
              {t('common.cancel')}
            </Button>
            {!client.archived && (
              <Button icon={<Archive className="size-4" />} onClick={() => void toggleArchive()} disabled={busy}>
                {t('clients.delete.archiveRecommended')}
              </Button>
            )}
            <Button variant="danger" icon={<Trash2 className="size-4" />} disabled={busy || !understood} onClick={() => void doDelete(true)}>
              {t('clients.delete.deleteWithOrders', { n: deleteInfo?.orders ?? 0 })}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 text-sm">
          <p>
            <b>{clientName(client)}</b> {t('clients.delete.hasPrefix')} <b>{deleteInfo?.orders}</b>{' '}
            {tp('clients.delete.linked', deleteInfo?.orders ?? 0)}.
          </p>
          <div className="rounded-2xl bg-mint/40 text-mint-ink p-3">
            <b>{t('clients.delete.archiveTerm')}</b>
            {t('clients.delete.archiveText')}
          </div>
          <div className="rounded-2xl bg-rose/40 text-rose-ink p-3">
            <b>{t('common.delete')}</b>
            {t('clients.delete.deleteText')}
          </div>
          <Checkbox
            label={t('clients.delete.understood', { n: deleteInfo?.orders ?? 0 })}
            checked={understood}
            onChange={setUnderstood}
          />
        </div>
      </Modal>
    </div>
  )
}

import { copyText } from '@/lib/clipboard'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Download, Image as ImageIcon, LayoutGrid, Pencil, Scissors, Sparkles, Trash2 } from 'lucide-react'
import { db } from '@/db/db'
import { ordersRepo } from '@/db/repos'
import {
  RUSH_LABEL,
  PRIVACY_LABEL,
  ORDER_STATUS_LABEL,
  ORDER_STATUSES,
  PLATFORM_LABEL,
  type OrderStatus,
  type StoredFile,
} from '@/db/types'
import { downloadBlob, formatBytes, formatDate } from '@/lib/download'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Select } from '@/ui/Field'
import { StatusPill, Swatch, Tag, Thumb } from '@/ui/misc'
import { PageHeader } from '@/ui/PageHeader'
import { formatEUR, priceOrder } from '@/lib/pricing'
import { daysRemaining, dueLabel, formatDateLong } from '@/lib/time'
import { useToast } from '@/ui/Toast'

function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function CommissionDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [confirm, setConfirm] = useState<'delete' | null>(null)

  const data = useLiveQuery(async () => {
    const order = await db.orders.get(id)
    if (!order) return { order: null }
    const [client, service, templates, sliceSets, files] = await Promise.all([
      db.clients.get(order.clientId),
      order.serviceId ? db.services.get(order.serviceId) : undefined,
      db.templates.where('orderId').equals(id).reverse().sortBy('createdAt'),
      db.sliceSets.where('orderId').equals(id).reverse().sortBy('createdAt'),
      db.files.bulkGet(order.generatedFileIds),
    ])
    const catIds = order.items.map((i) => i.catalogItemId).filter((x): x is string => !!x)
    const catalog = new Map((await db.catalogItems.bulkGet(catIds)).filter((c) => !!c).map((c) => [c!.id, c!]))
    // Show only deliverables in the files list (ZIPs and previews); slices are reachable via slice sets.
    const deliverables = files.filter((f): f is StoredFile => !!f && f.kind !== 'slice')
    return { order, client, service, templates, sliceSets, deliverables, catalog }
  }, [id])

  if (!data) return <p className="text-ink-soft">Caricamento…</p>
  if (!data.order)
    return (
      <div className="card p-8 text-center">
        <p className="font-semibold">Commissione non trovata.</p>
        <Link to="/commissions" className="text-deep-purple underline text-sm">Torna alle commissioni</Link>
      </div>
    )

  const { order, client, templates, sliceSets, deliverables, catalog } = data
  const latestTemplate = templates?.[0]

  async function setStatus(s: OrderStatus) {
    await ordersRepo.setStatus(order!.id, s)
    toast(`Stato aggiornato: ${ORDER_STATUS_LABEL[s]}.`)
  }

  return (
    <>
      <PageHeader
        eyebrow={`Commission · ${order.code}`}
        title={client?.name ?? 'Cliente rimosso'}
        description={`${order.items.length} asset · ${[...new Set(order.items.map((i) => i.serviceName))].join(', ') || '—'} · creata il ${formatDate(order.createdAt)}, modificata il ${formatDate(order.updatedAt)}`}
        actions={
          <>
            <Link to={`/commissions/${order.id}/edit`}>
              <Button variant="secondary" icon={<Pencil className="size-4" />}>Modifica</Button>
            </Link>
            <Link to={`/toolbox/template?order=${order.id}`}>
              <Button icon={<LayoutGrid className="size-4" />}>Create Template</Button>
            </Link>
          </>
        }
      />

      <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-5 items-start">
        <div className="grid gap-5 min-w-0">
          <Panel title={`Asset richiesti (${order.items.length})`}>
            <ul className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {order.items.map((it) => (
                <li key={it.id} className="rounded-2xl bg-canvas p-2">
                  <Thumb fileId={it.catalogItemId ? catalog.get(it.catalogItemId)?.imageFileId : undefined} className="w-full aspect-square" />
                  <p className="px-1 pt-2 font-mono text-[11px] font-semibold text-deep-purple">{it.code}</p>
                  <p className="px-1 text-sm font-semibold truncate">{it.name}</p>
                  {(it.tier || it.variant || it.notes) && (
                    <p className="px-1 text-xs text-ink-soft line-clamp-2">{[it.tier, it.variant, it.notes].filter(Boolean).join(' · ')}</p>
                  )}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Workflow file">
            <div className="grid sm:grid-cols-3 gap-3 mb-4">
              <Link to={`/toolbox/template?order=${order.id}`} className="rounded-2xl bg-lavender-light p-4 hover:bg-lavender transition-colors">
                <LayoutGrid className="size-5 text-deep-purple mb-2" />
                <p className="font-semibold text-sm">1 · Template</p>
                <p className="text-xs text-ink-soft">{templates.length ? `${templates.length} generati` : 'Genera la tavola'}</p>
              </Link>
              <Link
                to={latestTemplate ? `/toolbox/slicer?template=${latestTemplate.id}` : `/toolbox/slicer?order=${order.id}`}
                className="rounded-2xl bg-peach/60 p-4 hover:bg-peach transition-colors"
              >
                <Scissors className="size-5 text-peach-ink mb-2" />
                <p className="font-semibold text-sm">2 · Auto-Slicer</p>
                <p className="text-xs text-ink-soft">{sliceSets.length ? `${sliceSets.length} sessioni` : 'Ritaglia la tavola finita'}</p>
              </Link>
              <Link
                to={sliceSets[0] ? `/toolbox/export?set=${sliceSets[0].id}` : `/toolbox/slicer?order=${order.id}`}
                className="rounded-2xl bg-mint/60 p-4 hover:bg-mint transition-colors"
              >
                <Download className="size-5 text-mint-ink mb-2" />
                <p className="font-semibold text-sm">3 · Export & Preview</p>
                <p className="text-xs text-ink-soft">{deliverables.length ? `${deliverables.length} file` : 'Dopo lo slicing'}</p>
              </Link>
            </div>

            {templates.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold mb-2">Template</h3>
                <ul className="grid gap-1.5">
                  {templates.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 text-sm bg-canvas rounded-xl p-2">
                      <Thumb fileId={t.pngFileId} className="size-10" />
                      <span className="flex-1 min-w-0 truncate"><span className="font-mono text-deep-purple">{t.code}</span> · {t.cells.length} celle · {formatDate(t.createdAt)}</span>
                      <Link to={`/toolbox/template?template=${t.id}`} className="text-deep-purple font-semibold text-xs">Apri</Link>
                      <Link to={`/toolbox/slicer?template=${t.id}`} className="text-deep-purple font-semibold text-xs">Slice</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {sliceSets.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold mb-2">Ritagli</h3>
                <ul className="grid gap-1.5">
                  {sliceSets.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 text-sm bg-canvas rounded-xl p-2">
                      <span className="flex -space-x-2">{s.items.slice(0, 4).map((i) => <Thumb key={i.fileId} fileId={i.fileId} className="size-9 ring-2 ring-surface" />)}</span>
                      <span className="flex-1">{s.items.length} asset · {formatDate(s.createdAt)}</span>
                      <Link to={`/toolbox/export?set=${s.id}`} className="text-deep-purple font-semibold text-xs">Export</Link>
                      <Link to={`/toolbox/preview?set=${s.id}`} className="text-deep-purple font-semibold text-xs">Preview</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {deliverables.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-2">File generati</h3>
                <ul className="grid gap-1.5">
                  {deliverables.map((f) => (
                    <li key={f.id} className="flex items-center gap-3 text-sm bg-canvas rounded-xl p-2">
                      {f.mime.startsWith('image/') ? <Thumb fileId={f.id} className="size-9" /> : <span className="grid place-items-center size-9 rounded-xl bg-lavender text-deep-purple"><Archive className="size-4" /></span>}
                      <span className="flex-1 min-w-0 truncate">{f.name}</span>
                      <span className="text-xs text-ink-soft">{formatBytes(f.size)}</span>
                      <button type="button" className="text-deep-purple font-semibold text-xs" onClick={() => downloadBlob(f.blob, f.name)}>Scarica</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>

          <Panel title="Reference & note">
            {order.referenceFileIds.length ? (
              <ul className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-4">
                {order.referenceFileIds.map((fid) => <li key={fid}><Thumb fileId={fid} className="w-full aspect-square" fit="cover" /></li>)}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft mb-3 flex items-center gap-2"><ImageIcon className="size-4" /> Nessuna reference.</p>
            )}
            <p className="text-sm whitespace-pre-wrap">{order.notes || <span className="text-ink-soft">Nessuna nota.</span>}</p>
          </Panel>
        </div>

        <div className="grid gap-5">
          <Panel title="Stato">
            <div className="flex items-center gap-3 mb-4">
              <StatusPill status={order.status} />
            </div>
            <Select aria-label="Cambia stato" value={order.status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
              {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
            </Select>
            <ol className="mt-4 grid gap-2 border-l-2 border-lavender pl-4">
              {[...order.statusHistory].reverse().map((h, i) => (
                <li key={i} className="text-xs">
                  <span className="font-semibold">{ORDER_STATUS_LABEL[h.status]}</span>
                  <span className="text-ink-soft"> · {new Date(h.at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel title="Dettagli">
            <dl className="grid gap-2.5 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">Cliente</dt><dd>{client ? <Link className="font-semibold text-deep-purple" to={`/clients/${client.id}`}>{client.name} · {client.code}</Link> : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">Piattaforme</dt><dd className="flex gap-1 flex-wrap justify-end">{order.platforms.map((p) => <Tag key={p}>{PLATFORM_LABEL[p]}</Tag>)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">Deadline</dt><dd className="text-right">{order.deadline ? <>{formatDateLong(order.deadline.date)}<span className="block text-xs text-ink-soft">{dueLabel(daysRemaining(order.deadline)).label} · {order.deadline.tz}</span></> : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">Rush</dt><dd>{RUSH_LABEL[order.rush ?? 'standard']}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">Commercial</dt><dd>{order.commercial ? 'Sì' : 'No'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">Privacy</dt><dd className="text-right">{PRIVACY_LABEL[order.privacy?.option ?? 'public']}{order.privacy?.notes && <span className="block text-xs text-ink-soft">{order.privacy.notes}</span>}</dd></div>
            </dl>
          </Panel>

          <Panel title="Pricing">
            <PriceBreakdownList order={order} />
          </Panel>

          <Panel title="Palette">
            {order.palette.length ? (
              <ul className="grid gap-2">
                {order.palette.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="flex items-center gap-3 w-full text-left text-sm rounded-xl hover:bg-canvas p-1"
                      onClick={async () => toast((await copyText(c.hex)) ? `${c.hex} copiato.` : 'Copia non riuscita.', 'success')}
                    >
                      <Swatch hex={c.hex} />
                      <span className="font-mono">{c.hex}</span>
                      <span className="text-ink-soft truncate">{c.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">Nessun colore.</p>
            )}
          </Panel>

          <div className="flex flex-wrap gap-2">
            {order.status !== 'archived' && (
              <Button variant="ghost" icon={<Archive className="size-4" />} onClick={() => setStatus('archived')}>Archivia</Button>
            )}
            {order.status === 'draft' && (
              <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirm('delete')}>Elimina bozza</Button>
            )}
            <Link to={`/toolbox/preview?order=${order.id}`}>
              <Button variant="ghost" icon={<Sparkles className="size-4" />}>Preview</Button>
            </Link>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirm === 'delete'}
        title="Eliminare questa bozza?"
        danger
        confirmLabel="Elimina"
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          await ordersRepo.deleteDraft(order.id)
          toast('Bozza eliminata.')
          navigate('/commissions')
        }}
      >
        <p>L'operazione non può essere annullata.</p>
      </ConfirmDialog>
    </>
  )
}

/** Snapshot breakdown: the rules stored on the order, not today's settings. */
function PriceBreakdownList({ order }: { order: import('@/db/types').Order }) {
  const p = priceOrder(order)
  const row = (label: string, v: number) => (
    <div className="flex justify-between gap-2">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="tabular-nums">{formatEUR(v)}</dd>
    </div>
  )
  return (
    <dl className="grid gap-1.5 text-sm">
      {row(`Base (${order.items.length} asset)`, p.base)}
      {p.commercial > 0 && row(`+ Commercial (${p.commercialPct}%)`, p.commercial)}
      {p.privacy > 0 && row('+ Privacy fee (NDA)', p.privacy)}
      {p.rush > 0 && row(`+ Rush (${p.rushPct}%)`, p.rush)}
      {p.overridden && row('Calcolato', p.computed)}
      <div className="flex justify-between gap-2 border-t border-line pt-2 mt-1 font-display text-xl font-semibold">
        <dt>{p.overridden ? 'Prezzo concordato' : 'Total'}</dt>
        <dd className="tabular-nums">{formatEUR(p.total)}</dd>
      </div>
    </dl>
  )
}

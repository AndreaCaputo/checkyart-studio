import { useT } from '@/i18n'
import { serviceLabel } from '@/lib/serviceName'
import { copyText } from '@/lib/clipboard'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Download, Image as ImageIcon, LayoutGrid, MessageSquareText, Pencil, Scissors, Sparkles, Trash2 } from 'lucide-react'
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
import { selectionsFromLegacy } from '@/lib/serviceOptions'
import { ItemChoices, SelectionSummary } from './ChoiceViews'
import { FilesToDeliver } from './FilesToDeliver'
import { MessageModal } from './MessageModal'
import { PaymentPanel } from './PaymentPanel'
import { PriceRows } from './PriceRows'
import { ProgressPanel } from './ProgressPanel'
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
  const { t, tp, locale } = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [confirm, setConfirm] = useState<'delete' | null>(null)
  const [writing, setWriting] = useState(false)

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

  if (!data) return <p className="text-ink-soft">{t('common.loading')}</p>
  if (!data.order)
    return (
      <div className="card p-8 text-center">
        <p className="font-semibold">{t('commissions.detail.notFound')}</p>
        <Link to="/commissions" className="text-deep-purple underline text-sm">{t('commissions.detail.backToList')}</Link>
      </div>
    )

  const { order, client, templates, sliceSets, deliverables, catalog } = data
  const latestTemplate = templates?.[0]
  // Orders made before 3.0: derived for display only, the stored order is priced as it is.
  const selections = order.serviceSelections ?? selectionsFromLegacy(order)

  async function setStatus(s: OrderStatus) {
    await ordersRepo.setStatus(order!.id, s)
    toast(t('commissions.detail.statusUpdated', { status: ORDER_STATUS_LABEL[s] }))
  }

  return (
    <>
      <PageHeader
        eyebrow={t('commissions.detail.eyebrow', { code: order.code })}
        title={client?.name ?? t('commissions.list.clientRemoved')}
        description={t('commissions.detail.summary', {
          assets: tp('commissions.assetCount', order.items.length),
          services: [...new Set(order.items.map((i) => serviceLabel(i.serviceName)))].join(', ') || '—',
          created: formatDate(order.createdAt),
          updated: formatDate(order.updatedAt),
        })}
        actions={
          <>
            <Button variant="secondary" icon={<MessageSquareText className="size-4" />} onClick={() => setWriting(true)}>{t('commissions.msg.open')}</Button>
            <Link to={`/commissions/${order.id}/edit`}>
              <Button variant="secondary" icon={<Pencil className="size-4" />}>{t('common.edit')}</Button>
            </Link>
            <Link to={`/toolbox/template?order=${order.id}`}>
              <Button icon={<LayoutGrid className="size-4" />}>{t('commissions.detail.createTemplate')}</Button>
            </Link>
          </>
        }
      />

      <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-5 items-start">
        <div className="grid gap-5 min-w-0">
          <Panel title={t('commissions.detail.assetsRequested', { n: order.items.length })}>
            <ul className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {order.items.map((it) => (
                <li key={it.id} className="rounded-2xl bg-canvas p-2">
                  <Thumb fileId={it.catalogItemId ? catalog.get(it.catalogItemId)?.imageFileId : undefined} className="w-full aspect-square" />
                  <p className="px-1 pt-2 font-mono text-[11px] font-semibold text-deep-purple">{it.code}</p>
                  <p className="px-1 text-sm font-semibold truncate">{it.name}</p>
                  {(it.tier || it.variant || it.notes) && (
                    <p className="px-1 text-xs text-ink-soft line-clamp-2">{[it.tier, it.variant, it.notes].filter(Boolean).join(' · ')}</p>
                  )}
                  <div className="px-1">
                    <ItemChoices addons={it.addons} customizations={it.customizations} />
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          {order.items.length > 0 && (
            <Panel title={t('commissions.choices.licensesExtras')}>
              <SelectionSummary items={order.items} selections={selections} />
            </Panel>
          )}

          <FilesToDeliver order={order} />

          <Panel title={t('commissions.detail.workflow')}>
            <div className="grid sm:grid-cols-3 gap-3 mb-4">
              <Link to={`/toolbox/template?order=${order.id}`} className="rounded-2xl bg-lavender-light p-4 hover:bg-lavender transition-colors">
                <LayoutGrid className="size-5 text-deep-purple mb-2" />
                <p className="font-semibold text-sm">{t('commissions.detail.step1')}</p>
                <p className="text-xs text-ink-soft">{templates.length ? tp('commissions.detail.templatesDone', templates.length) : t('commissions.detail.templateNone')}</p>
              </Link>
              <Link
                to={latestTemplate ? `/toolbox/slicer?template=${latestTemplate.id}` : `/toolbox/slicer?order=${order.id}`}
                className="rounded-2xl bg-peach/60 p-4 hover:bg-peach transition-colors"
              >
                <Scissors className="size-5 text-peach-ink mb-2" />
                <p className="font-semibold text-sm">{t('commissions.detail.step2')}</p>
                <p className="text-xs text-ink-soft">{sliceSets.length ? tp('commissions.detail.sessions', sliceSets.length) : t('commissions.detail.slicerNone')}</p>
              </Link>
              <Link
                to={sliceSets[0] ? `/toolbox/export?set=${sliceSets[0].id}` : `/toolbox/slicer?order=${order.id}`}
                className="rounded-2xl bg-mint/60 p-4 hover:bg-mint transition-colors"
              >
                <Download className="size-5 text-mint-ink mb-2" />
                <p className="font-semibold text-sm">{t('commissions.detail.step3')}</p>
                <p className="text-xs text-ink-soft">{deliverables.length ? tp('commissions.detail.files', deliverables.length) : t('commissions.detail.exportNone')}</p>
              </Link>
            </div>

            {templates.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold mb-2">{t('commissions.detail.templates')}</h3>
                <ul className="grid gap-1.5">
                  {templates.map((tpl) => (
                    <li key={tpl.id} className="flex items-center gap-3 text-sm bg-canvas rounded-xl p-2">
                      <Thumb fileId={tpl.pngFileId} className="size-10" />
                      <span className="flex-1 min-w-0 truncate"><span className="font-mono text-deep-purple">{tpl.code}</span> · {tp('commissions.detail.cells', tpl.cells.length)} · {formatDate(tpl.createdAt)}</span>
                      <Link to={`/toolbox/template?template=${tpl.id}`} className="text-deep-purple font-semibold text-xs">{t('commissions.detail.open')}</Link>
                      <Link to={`/toolbox/slicer?template=${tpl.id}`} className="text-deep-purple font-semibold text-xs">{t('commissions.detail.slice')}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {sliceSets.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold mb-2">{t('commissions.detail.slices')}</h3>
                <ul className="grid gap-1.5">
                  {sliceSets.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 text-sm bg-canvas rounded-xl p-2">
                      <span className="flex -space-x-2">{s.items.slice(0, 4).map((i) => <Thumb key={i.fileId} fileId={i.fileId} className="size-9 ring-2 ring-surface" />)}</span>
                      <span className="flex-1">{tp('commissions.assetCount', s.items.length)} · {formatDate(s.createdAt)}</span>
                      <Link to={`/toolbox/export?set=${s.id}`} className="text-deep-purple font-semibold text-xs">{t('commissions.detail.export')}</Link>
                      <Link to={`/toolbox/preview?set=${s.id}`} className="text-deep-purple font-semibold text-xs">{t('commissions.detail.preview')}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {deliverables.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-2">{t('commissions.detail.generatedFiles')}</h3>
                <ul className="grid gap-1.5">
                  {deliverables.map((f) => (
                    <li key={f.id} className="flex items-center gap-3 text-sm bg-canvas rounded-xl p-2">
                      {f.mime.startsWith('image/') ? <Thumb fileId={f.id} className="size-9" /> : <span className="grid place-items-center size-9 rounded-xl bg-lavender text-deep-purple"><Archive className="size-4" /></span>}
                      <span className="flex-1 min-w-0 truncate">{f.name}</span>
                      <span className="text-xs text-ink-soft">{formatBytes(f.size)}</span>
                      <button type="button" className="text-deep-purple font-semibold text-xs" onClick={() => downloadBlob(f.blob, f.name)}>{t('commissions.detail.download')}</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>

          <Panel title={t('commissions.detail.refsNotes')}>
            {order.referenceFileIds.length ? (
              <ul className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-4">
                {order.referenceFileIds.map((fid) => <li key={fid}><Thumb fileId={fid} className="w-full aspect-square" fit="cover" /></li>)}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft mb-3 flex items-center gap-2"><ImageIcon className="size-4" /> {t('commissions.detail.noRefs')}</p>
            )}
            <p className="text-sm whitespace-pre-wrap">{order.notes || <span className="text-ink-soft">{t('commissions.detail.noNotes')}</span>}</p>
          </Panel>
        </div>

        <div className="grid gap-5">
          <Panel title={t('commissions.detail.status')}>
            <div className="flex items-center gap-3 mb-4">
              <StatusPill status={order.status} />
            </div>
            <Select aria-label={t('commissions.detail.changeStatus')} value={order.status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
              {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
            </Select>
            <ol className="mt-4 grid gap-2 border-l-2 border-lavender pl-4">
              {[...order.statusHistory].reverse().map((h, i) => (
                <li key={i} className="text-xs">
                  <span className="font-semibold">{ORDER_STATUS_LABEL[h.status]}</span>
                  <span className="text-ink-soft"> · {new Date(h.at).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })}</span>
                </li>
              ))}
            </ol>
          </Panel>

          <ProgressPanel order={order} />

          <PaymentPanel order={order} />

          <Panel title={t('commissions.detail.details')}>
            <dl className="grid gap-2.5 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">{t('commissions.detail.client')}</dt><dd>{client ? <Link className="font-semibold text-deep-purple" to={`/clients/${client.id}`}>{client.name} · {client.code}</Link> : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">{t('commissions.detail.platforms')}</dt><dd className="flex gap-1 flex-wrap justify-end">{order.platforms.map((p) => <Tag key={p}>{PLATFORM_LABEL[p]}</Tag>)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">{t('commissions.deadline')}</dt><dd className="text-right">{order.deadline ? <>{formatDateLong(order.deadline.date)}<span className="block text-xs text-ink-soft">{dueLabel(daysRemaining(order.deadline)).label} · {order.deadline.tz}</span></> : '—'}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">{t('commissions.rush')}</dt><dd>{RUSH_LABEL[order.rush ?? 'standard']}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-soft">{t('commissions.privacy')}</dt><dd className="text-right">{PRIVACY_LABEL[order.privacy?.option ?? 'public']}{order.privacy?.notes && <span className="block text-xs text-ink-soft">{order.privacy.notes}</span>}</dd></div>
            </dl>
          </Panel>

          <Panel title={t('commissions.detail.pricing')}>
            <PriceBreakdownList order={order} />
          </Panel>

          <Panel title={t('commissions.paletteLabel')}>
            {order.palette.length ? (
              <ul className="grid gap-2">
                {order.palette.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="flex items-center gap-3 w-full text-left text-sm rounded-xl hover:bg-canvas p-1"
                      onClick={async () => toast((await copyText(c.hex)) ? t('commissions.detail.hexCopied', { hex: c.hex }) : t('commissions.detail.copyFailed'), 'success')}
                    >
                      <Swatch hex={c.hex} />
                      <span className="font-mono">{c.hex}</span>
                      <span className="text-ink-soft truncate">{c.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">{t('commissions.detail.noColors')}</p>
            )}
          </Panel>

          <div className="flex flex-wrap gap-2">
            {order.status !== 'archived' && (
              <Button variant="ghost" icon={<Archive className="size-4" />} onClick={() => setStatus('archived')}>{t('commissions.detail.archive')}</Button>
            )}
            {order.status === 'draft' && (
              <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirm('delete')}>{t('commissions.deleteDraft')}</Button>
            )}
            <Link to={`/toolbox/preview?order=${order.id}`}>
              <Button variant="ghost" icon={<Sparkles className="size-4" />}>{t('commissions.detail.preview')}</Button>
            </Link>
          </div>
        </div>
      </div>

      <MessageModal open={writing} onClose={() => setWriting(false)} order={order} client={client} />
      <ConfirmDialog
        open={confirm === 'delete'}
        title={t('commissions.deleteDraft.title')}
        danger
        confirmLabel={t('common.delete')}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          await ordersRepo.deleteDraft(order.id)
          toast(t('commissions.deleteDraft.done'))
          navigate('/commissions')
        }}
      >
        <p>{t('commissions.detail.cannotUndo')}</p>
      </ConfirmDialog>
    </>
  )
}

/** Snapshot breakdown: the rules stored on the order, not today's settings. */
function PriceBreakdownList({ order }: { order: import('@/db/types').Order }) {
  const { t } = useT()
  const p = priceOrder(order)
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-sm [&_dt]:text-ink-soft">
      <PriceRows price={p} rush={order.rush ?? 'standard'} count={order.items.length} />
      {p.overridden && (
        <>
          <dt>{t('commissions.priceComputed')}</dt>
          <dd className="tabular-nums text-right">{formatEUR(p.computed)}</dd>
        </>
      )}
      <div className="col-span-2 flex justify-between gap-2 border-t border-line pt-2 mt-1 font-display text-xl font-semibold">
        <span>{p.overridden ? t('commissions.priceAgreed') : t('commissions.total')}</span>
        <span className="tabular-nums">{formatEUR(p.total)}</span>
      </div>
    </dl>
  )
}

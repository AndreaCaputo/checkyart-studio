import { useState } from 'react'
import { Copy } from 'lucide-react'
import { clientsRepo } from '@/db/repos'
import type { Client, Order } from '@/db/types'
import { getLang, useT, type Lang, type TKey } from '@/i18n'
import { copyText } from '@/lib/clipboard'
import { buildMessage, MESSAGE_KINDS, suggestedMessage, type MessageKind } from '@/lib/messages'
import { Button } from '@/ui/Button'
import { Textarea } from '@/ui/Field'
import { Modal } from '@/ui/Modal'
import { Tabs } from '@/ui/misc'
import { useToast } from '@/ui/Toast'

const LABEL: Record<MessageKind, TKey> = {
  recap: 'commissions.msg.kindRecap',
  draft: 'commissions.msg.kindDraft',
  payment: 'commissions.msg.kindPayment',
  delivery: 'commissions.msg.kindDelivery',
}

export function MessageModal({ open, onClose, order, client }: { open: boolean; onClose: () => void; order: Order; client?: Client }) {
  const { t } = useT()
  return (
    <Modal open={open} onClose={onClose} title={t('commissions.msg.title')} size="lg">
      <Composer order={order} client={client} onDone={onClose} />
    </Modal>
  )
}

/** Mounted only while open, so it always starts from the commission as it is now. */
function Composer({ order, client, onDone }: { order: Order; client?: Client; onDone: () => void }) {
  const { t } = useT()
  const toast = useToast()
  const [kind, setKind] = useState<MessageKind>(() => suggestedMessage(order))
  const [lang, setLang] = useState<Lang>(client?.messageLang ?? getLang())
  const write = (k: MessageKind, l: Lang) => buildMessage(k, order, client?.name ?? '', l)
  const [text, setText] = useState(() => write(kind, lang))

  async function copy() {
    if (!(await copyText(text))) return toast(t('commissions.detail.copyFailed'), 'error')
    if (client && client.messageLang !== lang) await clientsRepo.update(client.id, { messageLang: lang })
    toast(t('commissions.msg.copied'))
    onDone()
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={kind}
          onChange={(k) => {
            setKind(k)
            setText(write(k, lang))
          }}
          options={MESSAGE_KINDS.map((k) => ({ value: k, label: t(LABEL[k]) }))}
        />
        <Tabs
          value={lang}
          onChange={(l) => {
            setLang(l)
            setText(write(kind, l))
          }}
          options={[
            { value: 'it' as Lang, label: 'IT' },
            { value: 'en' as Lang, label: 'EN' },
          ]}
        />
      </div>
      <Textarea aria-label={t('commissions.msg.text')} value={text} onChange={(e) => setText(e.target.value)} className="min-h-80" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-soft flex-1 min-w-56">{t('commissions.msg.hint')}</p>
        <Button icon={<Copy className="size-4" />} disabled={!text.trim()} onClick={() => void copy()}>
          {t('commissions.msg.copy')}
        </Button>
      </div>
    </div>
  )
}

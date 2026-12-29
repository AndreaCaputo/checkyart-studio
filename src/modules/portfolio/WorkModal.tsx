import { useRef, useState } from 'react'
import { RefreshCw, Trash2 } from 'lucide-react'
import { useT } from '@/i18n'
import { portfolioRepo } from '@/db/repos'
import type { PortfolioWork } from '@/db/types'
import { preparePortfolioImage } from '@/lib/portfolioImage'
import { parseTags } from '@/lib/publicPortfolio'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Checkbox, Field, Input, Textarea } from '@/ui/Field'
import { Modal } from '@/ui/Modal'
import { useToast } from '@/ui/Toast'
import { useBlobUrl, useFileUrl } from '@/ui/useFileUrl'
import { useImageErrorText } from './usePortfolioImport'

/** Edit one work. Mount with `key={work.id}`; nothing is stored until Save. */
export function WorkModal({ work, knownTags, onClose }: { work: PortfolioWork; knownTags: string[]; onClose: () => void }) {
  const { t } = useT()
  const toast = useToast()
  const errorText = useImageErrorText()
  const input = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState(work.title)
  const [description, setDescription] = useState(work.description)
  const [tags, setTags] = useState(work.tags.join(', '))
  const [date, setDate] = useState(work.date ?? '')
  const [visible, setVisible] = useState(work.visible)
  const [file, setFile] = useState<File>()
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const picked = useBlobUrl(file)
  const stored = useFileUrl(work.fileId)
  const current = parseTags(tags)
  const suggestions = knownTags.filter((k) => !current.some((c) => c.toLowerCase() === k.toLowerCase())).slice(0, 8)

  async function save() {
    setTried(true)
    if (!title.trim()) return
    setBusy(true)
    try {
      const images = file && (await preparePortfolioImage(file, file.name))
      await portfolioRepo.update(work.id, { title: title.trim(), description: description.trim(), tags: current, date: date || undefined, visible }, images)
      toast(t('common.saved'))
      onClose()
    } catch (e) {
      toast(errorText(e, file?.name ?? title), 'error')
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    setBusy(true)
    try {
      await portfolioRepo.remove(work.id)
      toast(t('portfolio.deleted', { title: work.title }))
      onClose()
    } catch (e) {
      toast(t('common.error', { message: (e as Error).message }), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Modal
        open
        size="lg"
        title={t('portfolio.edit.title')}
        onClose={() => !busy && onClose()}
        footer={
          <>
            <Button variant="danger" className="mr-auto" icon={<Trash2 className="size-4" />} disabled={busy} onClick={() => setConfirm(true)}>
              {t('common.delete')}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button disabled={busy} onClick={save}>
              {busy ? t('app.ui.wait') : t('common.save')}
            </Button>
          </>
        }
      >
        <div className="grid gap-6 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
          <div className="grid content-start gap-3">
            <div className="aspect-square overflow-hidden rounded-2xl bg-lavender-light">
              {(picked ?? stored) && <img src={picked ?? stored} alt={title} className="size-full object-contain" />}
            </div>
            <Button variant="secondary" icon={<RefreshCw className="size-4" />} disabled={busy} onClick={() => input.current?.click()}>
              {t('portfolio.edit.replace')}
            </Button>
            <input
              ref={input}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) setFile(e.target.files[0])
                e.target.value = ''
              }}
            />
          </div>
          <div className="grid content-start gap-4">
            <Field label={t('portfolio.edit.name')} error={tried && !title.trim() ? t('portfolio.edit.nameRequired') : undefined}>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label={t('portfolio.edit.description')} hint={t('portfolio.edit.descriptionHint')}>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <div className="grid gap-2">
              <Field label={t('portfolio.edit.tags')} hint={t('portfolio.edit.tagsHint')}>
                <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('portfolio.edit.tagsPlaceholder')} />
              </Field>
              {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setTags([...current, s].join(', '))}
                      className="rounded-full bg-lavender-light px-3 min-h-9 text-xs font-semibold text-deep-purple hover:bg-lavender"
                    >
                      + {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Field label={t('portfolio.edit.date')}>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Checkbox label={t('portfolio.edit.visible')} description={t('portfolio.edit.visibleHint')} checked={visible} onChange={setVisible} />
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={confirm} danger busy={busy} title={t('portfolio.delete.title')} confirmLabel={t('common.delete')} onCancel={() => setConfirm(false)} onConfirm={remove}>
        <p>{t('portfolio.delete.body', { title: work.title })}</p>
      </ConfirmDialog>
    </>
  )
}

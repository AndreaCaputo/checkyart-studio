import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, Plus, Trash2 } from 'lucide-react'
import { getArtistProfile } from '@/db/settings'
import type { ArtistProfile } from '@/db/types'
import { useT } from '@/i18n'
import { DragHandle } from '@/modules/catalog/parts'
import { Button } from '@/ui/Button'
import { Input, Textarea } from '@/ui/Field'
import { useFileUrl } from '@/ui/useFileUrl'
import { PickImage } from './ProfileImages'
import { Section } from './Section'
import { useRows } from './useRows'

const IDEAS = ['who', 'style', 'work', 'tools', 'rules'] as const

/** The "About me" page of the public site. Texts wait for "Save changes", the picture does not. */
export function AboutSection({ value: p, onChange }: { value: ArtistProfile; onChange: (p: ArtistProfile) => void }) {
  const { t } = useT()
  const about = p.about ?? []
  const { keys, sortable, edit, add, remove } = useRows(about, (next) => onChange({ ...p, about: next.length ? next : undefined }))
  const imageId = useLiveQuery(() => getArtistProfile().then((x) => x.aboutFileId), [])
  const image = useFileUrl(imageId)
  const ideas = IDEAS.map((x) => t(`settings.about.idea.${x}`)).filter((title) => !about.some((x) => x.title.trim() === title))
  return (
    <Section icon={BookOpen} title={t('settings.about.title')} description={t('settings.about.description')}>
      <div className="grid gap-5">
        <div className="grid gap-3">
          {about.length > 1 && <p className="text-xs text-ink-soft">{t('settings.profile.linksHint')}</p>}
          <ul ref={sortable.containerRef} className="grid gap-3 empty:hidden">
            {about.map((x, i) => {
              const key = keys[i]
              return (
                <li key={key} ref={sortable.rowRef(key)} style={sortable.rowStyle(key)} className="flex gap-1 rounded-2xl border border-line bg-surface p-2">
                  <DragHandle label={t('catalog.services.reorder', { name: x.title || String(i + 1) })} active={sortable.draggingId === key} {...sortable.handleProps(key)} />
                  <div className="grid min-w-0 flex-1 gap-2">
                    <div className="flex gap-1">
                      <Input aria-label={t('settings.about.sectionTitle')} value={x.title} maxLength={80} placeholder={t('settings.about.sectionTitle')} className="font-semibold" onChange={(e) => edit(i, { title: e.target.value })} />
                      <Button variant="ghost" className="size-11 shrink-0 px-0" aria-label={t('settings.about.remove')} icon={<Trash2 className="size-4" />} onClick={() => remove(i)} />
                    </div>
                    <Textarea aria-label={t('settings.about.sectionText')} value={x.text} maxLength={5000} rows={6} placeholder={t('settings.about.sectionText')} onChange={(e) => edit(i, { text: e.target.value })} />
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button icon={<Plus className="size-4" />} onClick={() => add({ title: '', text: '' })}>{t('settings.about.add')}</Button>
            {ideas.map((title) => (
              <Button key={title} variant="secondary" icon={<Plus className="size-4" />} onClick={() => add({ title, text: '' })}>{title}</Button>
            ))}
          </div>
          <p className="text-xs text-ink-soft">{t('settings.about.hint')}</p>
        </div>
        <div role="group" aria-label={t('settings.about.image')} className="grid gap-2">
          <p className="text-sm font-semibold">{t('settings.about.image')}</p>
          <p className="text-xs text-ink-soft">{t('settings.about.imageHint')}</p>
          {image && <img src={image} alt="" className="max-h-64 max-w-full justify-self-start rounded-xl bg-lavender-light object-contain" />}
          <PickImage field="aboutFileId" has={!!imageId} />
        </div>
      </div>
    </Section>
  )
}

import { Plus, Trash2 } from 'lucide-react'
import type { AboutSection } from '@/db/types'
import { useT } from '@/i18n'
import { DragHandle } from '@/modules/catalog/parts'
import { Button } from '@/ui/Button'
import { Input, Textarea } from '@/ui/Field'
import { useRows } from './useRows'

/** Titled texts for a page of the public site: add, remove, drag. `ideas` are titles ready to use. */
export function SectionsEditor({ value, ideas: titles, onChange }: { value?: AboutSection[]; ideas: string[]; onChange: (v: AboutSection[] | undefined) => void }) {
  const { t } = useT()
  const rows = value ?? []
  const { keys, sortable, edit, add, remove } = useRows(rows, (next) => onChange(next.length ? next : undefined))
  const ideas = titles.filter((title) => !rows.some((x) => x.title.trim() === title))
  return (
    <div className="grid gap-3">
      {rows.length > 1 && <p className="text-xs text-ink-soft">{t('settings.profile.linksHint')}</p>}
      <ul ref={sortable.containerRef} className="grid gap-3 empty:hidden">
        {rows.map((x, i) => {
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
  )
}

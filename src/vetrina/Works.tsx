/** The works of the public site: the filtered portfolio, the grid, and the large view. */
import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Palette } from 'lucide-react'
import { tagsOf } from '@/lib/publicPortfolio'
import type { ShowcaseWork } from '@/lib/showcase'
import { Button } from '@/ui/Button'
import { EmptyState, Tag } from '@/ui/plain'
import { PILL, SOFT, STRONG, type SiteImage } from './parts'
import { SiteDialog } from './SiteDialog'
import type { SiteText } from './text'

export function Works({ works, tag: wanted, onTag: setTag, Img, text }: { works: ShowcaseWork[]; tag?: string; onTag: (tag?: string) => void; Img: SiteImage; text: SiteText }) {
  const { t } = text
  const tags = useMemo(() => tagsOf(works), [works])
  const tag = wanted !== undefined && tags.includes(wanted) ? wanted : undefined
  const shown = works.filter((w) => !tag || w.tags.includes(tag))
  if (!works.length) return <EmptyState icon={Palette} title={t('site.works.empty')} />
  return (
    <section>
      <p className="mb-4 text-sm text-ink-soft">{t(shown.length === 1 ? 'site.works_one' : 'site.works_other', { n: shown.length })}</p>
      {tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t('site.filter')}>
          {[undefined, ...tags].map((x) => (
            <button key={x ?? ''} type="button" aria-pressed={tag === x} onClick={() => setTag(x)} className={`${PILL} ${tag === x ? STRONG : SOFT}`}>
              <span className="truncate">{x ?? t('site.all')}</span>
            </button>
          ))}
        </div>
      )}
      <WorkGrid works={shown} Img={Img} text={text} />
    </section>
  )
}

/** Each work opens large, with the arrows to go through the ones shown here. */
export function WorkGrid({ works: shown, Img, text: { t, day } }: { works: ShowcaseWork[]; Img: SiteImage; text: SiteText }) {
  const [openId, setOpenId] = useState<string>()
  const index = shown.findIndex((w) => w.id === openId)
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
        {shown.map((w) => (
          <li key={w.id} className="min-w-0">
            <button type="button" onClick={() => setOpenId(w.id)} className="card group flex size-full flex-col gap-2 p-2 text-left transition-colors hover:border-soft-purple sm:p-2.5">
              <span className="block aspect-square w-full overflow-hidden rounded-xl bg-lavender-light">
                <Img path={w.thumb} alt="" className="size-full object-contain transition-transform group-hover:scale-[1.03] motion-reduce:transition-none" />
              </span>
              <span className="w-full truncate px-1 text-sm font-semibold">{w.title}</span>
              {w.tags.length > 0 && (
                <span className="flex max-w-full flex-wrap gap-1 px-1 pb-1">{w.tags.map((x) => <Tag key={x}>{x}</Tag>)}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {index >= 0 && <Viewer work={shown[index]} Img={Img} t={t} day={day} onClose={() => setOpenId(undefined)} onPrev={index > 0 ? () => setOpenId(shown[index - 1].id) : undefined} onNext={index < shown.length - 1 ? () => setOpenId(shown[index + 1].id) : undefined} />}
    </>
  )
}

function Viewer({ work, Img, t, day, onClose, onPrev, onNext }: { work: ShowcaseWork; Img: SiteImage; t: SiteText['t']; day: SiteText['day']; onClose: () => void; onPrev?: () => void; onNext?: () => void }) {
  return (
    <SiteDialog
      wide
      title={work.title}
      t={t}
      onClose={onClose}
      onKey={(key) => {
        if (key === 'ArrowLeft') onPrev?.()
        if (key === 'ArrowRight') onNext?.()
      }}
    >
      <div className="grid max-h-[58dvh] w-full place-items-center overflow-hidden rounded-xl bg-lavender-light sm:h-[58dvh]">
        <Img key={work.image} path={work.image} alt={work.title} className="max-h-[58dvh] max-w-full object-contain" />
      </div>
      {work.description && <p className="whitespace-pre-line text-sm">{work.description}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {work.tags.map((x) => <Tag key={x}>{x}</Tag>)}
        {work.date && <span className="text-xs text-ink-soft">{day(work.date)}</span>}
      </div>
      <div className="flex justify-between gap-2">
        <Button variant="secondary" icon={<ArrowLeft className="size-4" />} disabled={!onPrev} onClick={onPrev}>{t('site.work.prev')}</Button>
        <Button variant="secondary" disabled={!onNext} onClick={onNext}>{t('site.work.next')} <ArrowRight className="size-4" /></Button>
      </div>
    </SiteDialog>
  )
}

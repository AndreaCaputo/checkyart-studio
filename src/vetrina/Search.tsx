/** Search of the public site: the field in the top bar and the page of results. */
import { useMemo, type KeyboardEvent, type RefObject } from 'react'
import { Search, SearchX, X } from 'lucide-react'
import type { ShowcaseData } from '@/lib/showcase'
import { searchSite } from '@/lib/siteSearch'
import { EmptyState } from '@/ui/plain'
import { EYEBROW, WIDE, type SiteImage, type SiteRoute } from './parts'
import { ServiceList } from './Services'
import type { SiteText } from './text'
import { WorkGrid } from './Works'

/** On phones it is hidden until the search is open, then it takes the place of the logo. */
export function SearchField({ input, value, open, over, onChange, onClose, t }: { input: RefObject<HTMLInputElement | null>; value: string; open: boolean; over: boolean; onChange: (v: string) => void; onClose: () => void; t: SiteText['t'] }) {
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.currentTarget.blur()
      onClose()
    }
    if (e.key === 'Enter') e.currentTarget.blur() // closes the keyboard of the phone
  }
  return (
    <div role="search" className={`relative min-w-0 flex-1 md:max-w-xl ${open ? '' : 'max-md:hidden'}`}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-deep-purple" aria-hidden />
      <input
        ref={input}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        aria-label={t('site.search')}
        placeholder={t('site.search.placeholder')}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKey}
        className={`h-11 w-full min-w-0 text-ellipsis rounded-full border pl-11 pr-11 text-base text-ink outline-none transition-colors placeholder:text-ink-soft focus:border-deep-purple [&::-webkit-search-cancel-button]:appearance-none ${over ? 'border-transparent bg-surface/90 shadow-sm' : 'border-line bg-canvas'}`}
      />
      {open && (
        <button type="button" onClick={onClose} aria-label={t('site.search.close')} className="absolute right-0 top-0 grid size-11 place-items-center rounded-full text-ink-soft hover:text-ink">
          <X className="size-5" />
        </button>
      )}
    </div>
  )
}

export function SearchResults({ data, query, Img, text, go }: { data: ShowcaseData; query: string; Img: SiteImage; text: SiteText; go: (r: SiteRoute) => void }) {
  const { t } = text
  const { works, services } = useMemo(() => searchSite(data, query), [data, query])
  const n = works.length + services.length
  const typed = query.trim()
  return (
    <main className={`${WIDE} flex-1 py-6 sm:py-8`}>
      <h1 className="text-3xl font-semibold tracking-tight">{t('site.search')}</h1>
      <p role="status" className="mt-1 text-sm text-ink-soft">{!typed ? t('site.search.hint') : n > 0 && t(n === 1 ? 'site.search.count_one' : 'site.search.count_other', { n })}</p>
      {typed && !n && <div className="mt-6"><EmptyState icon={SearchX} title={t('site.search.none', { query: typed })} description={t('site.search.noneHint')} /></div>}
      {services.length > 0 && (
        <section className="mt-6">
          <h2 className={`${EYEBROW} mb-3 font-sans`}>{t('site.nav.services')}</h2>
          <ServiceList services={services} data={data} Img={Img} text={text} go={go} />
        </section>
      )}
      {works.length > 0 && (
        <section className="mt-8">
          <h2 className={`${EYEBROW} mb-3 font-sans`}>{t('site.nav.portfolio')}</h2>
          <WorkGrid works={works} Img={Img} text={text} />
        </section>
      )}
    </main>
  )
}

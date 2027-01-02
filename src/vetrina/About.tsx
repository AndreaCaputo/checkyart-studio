/** Texts the artist wrote in the studio, shown as they are: "About me" and the terms of service. */
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import type { AboutSection } from '@/db/types'
import type { ShowcaseData } from '@/lib/showcase'
import { Bio } from './Profile'
import { PILL, type SiteImage } from './parts'
import { SiteDialog } from './SiteDialog'
import type { SiteText } from './text'

const Sections = ({ data, small }: { data: AboutSection[]; small?: boolean }) => (
  <div className={`grid max-w-[70ch] grid-cols-1 ${small ? 'gap-5' : 'gap-8'}`}>
    {data.map((x, i) => (
      <section key={i} className="min-w-0">
        {x.title && <h2 className={`mb-2 wrap-anywhere font-semibold ${small ? 'text-lg' : 'text-2xl'}`}>{x.title}</h2>}
        <p className={`whitespace-pre-line wrap-anywhere leading-relaxed text-ink-soft ${small ? 'text-sm' : ''}`}><Bio text={x.text} /></p>
      </section>
    ))}
  </div>
)

export function About({ about: { sections, image }, Img }: { about: NonNullable<ShowcaseData['artist']['about']>; Img: SiteImage }) {
  return (
    <div className={`card grid grid-cols-1 items-start gap-6 p-5 sm:p-8 ${image ? 'xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:gap-10' : ''}`}>
      {image && <Img path={image} alt="" className="max-h-[70dvh] max-w-full justify-self-center rounded-2xl bg-lavender-light object-contain xl:order-last" />}
      <Sections data={sections} />
    </div>
  )
}

export function TermsPage({ terms, t, onBack }: { terms: AboutSection[]; t: SiteText['t']; onBack: () => void }) {
  return (
    <article>
      <button type="button" onClick={onBack} className={`${PILL} mb-3 -ml-4 text-deep-purple hover:bg-lavender-light`}>
        <ArrowLeft className="size-4" /> {t('site.back')}
      </button>
      <h1 className="mb-6 text-3xl font-semibold tracking-tight sm:text-4xl">{t('site.terms')}</h1>
      <div className="card p-5 sm:p-8"><Sections data={terms} /></div>
    </article>
  )
}

/** Opens over the page, so a request being written stays where it is. */
export function TermsLink({ terms, t }: { terms: AboutSection[]; t: SiteText['t'] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center text-sm font-semibold text-deep-purple underline underline-offset-2">{t('site.terms.read')}</button>
      {open && <SiteDialog title={t('site.terms')} t={t} onClose={() => setOpen(false)}><Sections data={terms} small /></SiteDialog>}
    </>
  )
}

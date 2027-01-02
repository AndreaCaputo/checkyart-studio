/** "About me": the texts the artist wrote in the studio, as they are. */
import type { ShowcaseData } from '@/lib/showcase'
import { Bio } from './Profile'
import type { SiteImage } from './parts'

export function About({ about: { sections, image }, Img }: { about: NonNullable<ShowcaseData['artist']['about']>; Img: SiteImage }) {
  return (
    <div className={`card grid grid-cols-1 items-start gap-6 p-5 sm:p-8 ${image ? 'xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:gap-10' : ''}`}>
      {image && <Img path={image} alt="" className="max-h-[70dvh] max-w-full justify-self-center rounded-2xl bg-lavender-light object-contain xl:order-last" />}
      <div className="grid max-w-[70ch] grid-cols-1 gap-8">
        {sections.map((x, i) => (
          <section key={i} className="min-w-0">
            {x.title && <h2 className="mb-2 wrap-anywhere text-2xl font-semibold">{x.title}</h2>}
            <p className="whitespace-pre-line wrap-anywhere leading-relaxed text-ink-soft"><Bio text={x.text} /></p>
          </section>
        ))}
      </div>
    </div>
  )
}

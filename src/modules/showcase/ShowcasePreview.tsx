import { createContext, useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft } from 'lucide-react'
import { useT } from '@/i18n'
import type { ShowcaseImage, Watermark } from '@/lib/showcase'
import { DEFAULT_THEME, type ThemeId } from '@/lib/themes'
import { useBlobUrl } from '@/ui/useFileUrl'
import { Showcase, type SiteImage, type SiteRoute } from '@/vetrina/Showcase'
import type { SiteLang } from '@/vetrina/text'
import { buildFromDb, drawImage, getChoices } from './store'

/** One picture at a time: many large drawings decoded together can crash Safari. */
let queue: Promise<unknown> = Promise.resolve()
export function useSignedCopy(image: ShowcaseImage | undefined, mark: Watermark | undefined): string | undefined {
  const [blob, setBlob] = useState<Blob>()
  const { fileId, size } = image ?? {}
  const { text, strength } = mark ?? {}
  useEffect(() => {
    if (!fileId || !size || !text || !strength) return
    let live = true
    queue = queue.then(async () => {
      if (!live) return
      const b = await drawImage({ fileId, size }, { text, strength }).catch(() => undefined)
      if (live) setBlob(b)
    })
    return () => {
      live = false
    }
  }, [fileId, size, text, strength])
  return useBlobUrl(blob)
}

const Source = createContext<{ images: Map<string, ShowcaseImage>; mark: Watermark } | undefined>(undefined)
const Img: SiteImage = ({ path, alt, className }) => {
  const src = useContext(Source)
  const url = useSignedCopy(src?.images.get(path), src?.mark)
  return url ? <img src={url} alt={alt} className={className} draggable={false} /> : <span className={`block ${className}`} />
}

/** The public site exactly as it would be published now, on this device only. */
export function ShowcasePreviewPage() {
  const { t, lang: studioLang } = useT()
  const [lang, setLang] = useState<SiteLang>(studioLang)
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME)
  const [route, setRoute] = useState<SiteRoute>({ page: 'portfolio' })
  const built = useLiveQuery(async () => ({ ...(await buildFromDb()), mark: (await getChoices()).watermark }), [])
  return (
    <div className="min-h-dvh">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-deep-purple px-4 py-2 text-on-accent sm:px-6">
        <Link to="/showcase" className="inline-flex min-h-11 items-center gap-2 rounded-full text-sm font-semibold">
          <ArrowLeft className="size-4" /> {t('showcase.preview.back')}
        </Link>
        <p className="text-sm">{t('showcase.preview.banner')}</p>
      </div>
      {built && (
        <Source value={built}>
          {/* The site has its own theme, whatever the studio uses; here the choice is only a try. */}
          <div data-theme={theme} className="bg-canvas text-ink">
            <Showcase
              data={built.data}
              Img={Img}
              lang={lang}
              onLang={setLang}
              theme={theme}
              onTheme={setTheme}
              route={route}
              go={(r) => {
                setRoute(r)
                window.scrollTo(0, 0)
              }}
            />
          </div>
        </Source>
      )}
    </div>
  )
}

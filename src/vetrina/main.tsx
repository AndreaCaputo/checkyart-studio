/** Entry point of the public site (built with vite.vetrina.config.ts). */
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ImageOff } from 'lucide-react'
import type { ShowcaseData } from '@/lib/showcase'
import { DEFAULT_THEME, isThemeId, themeInfo, type ThemeId } from '@/lib/themes'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/plain'
import { Showcase, type SiteImage, type SiteRoute } from './Showcase'
import { siteText, type SiteLang } from './text'
import { UpdateNotice } from './UpdateNotice'
import '../index.css'

const LANG_KEY = 'checkyart.site.lang'
function firstLang(): SiteLang {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (saved === 'it' || saved === 'en') return saved
  } catch {
    /* private mode */
  }
  return navigator.language.toLowerCase().startsWith('it') ? 'it' : 'en'
}

/** Must match public-vetrina/theme.js, which applies it before the first paint. */
const THEME_KEY = 'checkyart.site.theme'
function firstTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (isThemeId(saved)) return saved
  } catch {
    /* private mode */
  }
  return DEFAULT_THEME
}

/** "#/services/ID", "#/services/ID/compose", "#/about", "#/search", "#/terms" */
function readRoute(): SiteRoute {
  const [page, id, sub] = location.hash.replace(/^#\/?/, '').split('/')
  return page === 'services' ? { page, id: id || undefined, compose: sub === 'compose' } : { page: page === 'about' || page === 'search' || page === 'terms' ? page : 'portfolio' }
}
const hashOf = (r: SiteRoute) => {
  if (r.page === 'portfolio') return '#/'
  return r.page === 'services' ? `#/services${r.id ? `/${r.id}${r.compose ? '/compose' : ''}` : ''}` : `#/${r.page}`
}

const Img: SiteImage = ({ path, alt, className, style }) => (
  <img src={`./${path}`} alt={alt} className={className} style={style} loading="lazy" decoding="async" draggable={false} onContextMenu={(e) => e.preventDefault()} />
)

function Site() {
  const [lang, setLang] = useState(firstLang)
  const [theme, setTheme] = useState(firstTheme)
  const [route, setRoute] = useState(readRoute)
  const [data, setData] = useState<ShowcaseData | null>()
  useEffect(() => {
    const load = async () => {
      const res = await fetch('./data/showcase.json', { cache: 'no-cache' })
      if (!res.ok) throw new Error(String(res.status))
      const d = (await res.json()) as ShowcaseData
      document.title = d.artist.name
      setData(d)
    }
    load().catch(() => setData(null))
    const onHash = () => setRoute(readRoute())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeInfo(theme).metaColor)
  }, [theme])
  if (data === undefined) return null
  if (data === null) {
    const { t } = siteText(lang)
    return (
      <main className="mx-auto max-w-xl p-6">
        <EmptyState
          icon={ImageOff}
          title={t('site.error.title')}
          description={t('site.error.body')}
          action={<Button onClick={() => location.reload()}>{t('site.retry')}</Button>}
        />
      </main>
    )
  }
  // At once, not when the address has changed: a letter typed in the search must not get lost.
  const go = (r: SiteRoute, replace = false) => {
    setRoute(r)
    if (replace) history.replaceState(null, '', hashOf(r))
    else location.hash = hashOf(r)
  }
  const changeLang = (l: SiteLang) => {
    setLang(l)
    try {
      localStorage.setItem(LANG_KEY, l)
    } catch {
      /* private mode */
    }
  }
  const changeTheme = (v: ThemeId) => {
    setTheme(v)
    try {
      localStorage.setItem(THEME_KEY, v)
    } catch {
      /* private mode */
    }
  }
  return (
    <>
      <Showcase data={data} Img={Img} lang={lang} onLang={changeLang} theme={theme} onTheme={changeTheme} route={route} go={go} />
      <UpdateNotice updatedAt={data.updatedAt} t={siteText(lang).t} />
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Site />
  </StrictMode>,
)

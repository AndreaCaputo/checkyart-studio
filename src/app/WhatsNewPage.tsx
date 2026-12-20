import { useEffect } from 'react'
import { Sparkles } from 'lucide-react'
import { APP_VERSION } from '@/db/backup'
import { useT } from '@/i18n'
import { formatDateLong } from '@/lib/time'
import { PageHeader } from '@/ui/PageHeader'
import { CHANGELOG } from './changelog'
import { markVersionSeen } from './whatsNew'

export function WhatsNewPage() {
  const { t, lang, locale } = useT()
  useEffect(() => {
    void markVersionSeen()
  }, [])

  return (
    <>
      <PageHeader title={t('app.whatsNew.title')} description={t('app.whatsNew.description', { version: APP_VERSION })} />
      <div className="grid gap-6 max-w-3xl">
        {CHANGELOG.map((r, i) => (
          <article key={r.version} className="card p-5 sm:p-6" aria-labelledby={`v-${r.version}`}>
            <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id={`v-${r.version}`} className="text-2xl font-semibold">
                {t('app.whatsNew.version', { version: r.version })}
              </h2>
              <span className="text-sm text-ink-soft">{formatDateLong(r.date, locale)}</span>
              {i === 0 && r.version === APP_VERSION && (
                <span className="inline-flex items-center gap-1 rounded-full bg-lavender px-2.5 py-0.5 text-xs font-bold text-deep-purple">
                  <Sparkles className="size-3" aria-hidden /> {t('app.whatsNew.current')}
                </span>
              )}
            </header>
            <p className="mt-2 font-semibold">{r[lang].headline}</p>
            <div className="mt-4 grid gap-5">
              {r[lang].sections.map((s) => (
                <section key={s.title}>
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-deep-purple">{s.title}</h3>
                  <ul className="mt-2 grid gap-1.5 text-sm leading-relaxed">
                    {s.items.map((it) => (
                      <li key={it} className="flex gap-2">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-soft-purple" aria-hidden />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </article>
        ))}
      </div>
    </>
  )
}

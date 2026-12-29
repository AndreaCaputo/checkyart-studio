import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, ExternalLink, Palette } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { getArtistProfile } from '@/db/settings'
import { STUDIO_STATUS_LABEL, type StudioStatus } from '@/db/types'
import { publicPortfolio, tagsOf, type PublicPortfolio, type PublicWork } from '@/lib/publicPortfolio'
import { formatDateLong } from '@/lib/time'
import { Button } from '@/ui/Button'
import { EmptyState, Tag, Thumb } from '@/ui/misc'
import { Modal } from '@/ui/Modal'
import { useFileUrl } from '@/ui/useFileUrl'
import { TagFilter } from './TagFilter'

const STATUS_TONE: Record<StudioStatus, 'mint' | 'butter' | 'rose'> = { open: 'mint', waitlist: 'butter', closed: 'rose' }

/** What a client would see, on this device only: the page reads nothing but `publicPortfolio`. */
export function ClientPreviewPage() {
  const { t } = useT()
  const data = useLiveQuery(async () => publicPortfolio(await db.portfolio.toArray(), await getArtistProfile()), [])
  return (
    <div className="min-h-dvh">
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-1 bg-deep-purple px-4 py-2 text-on-accent sm:px-6">
        <Link to="/portfolio" className="inline-flex min-h-11 items-center gap-2 rounded-full text-sm font-semibold">
          <ArrowLeft className="size-4" /> {t('portfolio.preview.back')}
        </Link>
        <p className="text-sm">{t('portfolio.preview.banner')}</p>
      </div>
      {data && <ClientPortfolio data={data} />}
    </div>
  )
}

function ClientPortfolio({ data }: { data: PublicPortfolio }) {
  const { t } = useT()
  const { artist, works } = data
  const [tag, setTag] = useState<string>()
  const [openId, setOpenId] = useState<string>()
  const tags = useMemo(() => tagsOf(works), [works])
  const active = tag && tags.includes(tag) ? tag : undefined
  const shown = works.filter((w) => !active || w.tags.includes(active))
  const index = shown.findIndex((w) => w.id === openId)
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <header className="mb-10 grid justify-items-start gap-4">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{artist.name}</h1>
        <Tag tone={STATUS_TONE[artist.status]}>{t('portfolio.preview.commissions', { status: STUDIO_STATUS_LABEL[artist.status] })}</Tag>
        {artist.bio.trim() && <p className="max-w-2xl whitespace-pre-line text-ink-soft">{artist.bio}</p>}
        {artist.links.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {artist.links.map((l) => (
              <a
                key={l.url}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-lavender-light px-4 text-sm font-semibold text-deep-purple hover:bg-lavender"
              >
                {l.label} <ExternalLink className="size-3.5" />
              </a>
            ))}
          </div>
        )}
      </header>
      {works.length === 0 ? (
        <EmptyState icon={Palette} title={t('portfolio.preview.empty')} description={t('portfolio.preview.emptyBody')} />
      ) : (
        <>
          <TagFilter tags={tags} value={active} onChange={setTag} />
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3">
            {shown.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => setOpenId(w.id)} className="grid w-full gap-2 text-left">
                  <Thumb fileId={w.thumbFileId} alt="" className="aspect-square w-full" />
                  <span className="truncate text-sm font-semibold">{w.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {index >= 0 && (
        <WorkViewer
          work={shown[index]}
          onClose={() => setOpenId(undefined)}
          onPrev={index > 0 ? () => setOpenId(shown[index - 1].id) : undefined}
          onNext={index < shown.length - 1 ? () => setOpenId(shown[index + 1].id) : undefined}
        />
      )}
    </main>
  )
}

function WorkViewer({ work, onClose, onPrev, onNext }: { work: PublicWork; onClose: () => void; onPrev?: () => void; onNext?: () => void }) {
  const { t, locale } = useT()
  const url = useFileUrl(work.fileId)
  return (
    <Modal
      open
      size="xl"
      title={work.title}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" icon={<ArrowLeft className="size-4" />} disabled={!onPrev} onClick={onPrev}>
            {t('portfolio.preview.prev')}
          </Button>
          <Button variant="secondary" disabled={!onNext} onClick={onNext}>
            {t('portfolio.preview.next')} <ArrowRight className="size-4" />
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="grid h-[55dvh] place-items-center overflow-hidden rounded-2xl bg-lavender-light">
          {url && <img src={url} alt={work.title} className="max-h-[55dvh] max-w-full object-contain" />}
        </div>
        {work.description && <p className="whitespace-pre-line text-sm">{work.description}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {work.tags.map((x) => (
            <Tag key={x}>{x}</Tag>
          ))}
          {work.date && <span className="text-xs text-ink-soft">{formatDateLong(work.date, locale)}</span>}
        </div>
      </div>
    </Modal>
  )
}

import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, ScrollText } from 'lucide-react'
import { getArtistProfile } from '@/db/settings'
import type { ArtistProfile } from '@/db/types'
import { useT } from '@/i18n'
import { useFileUrl } from '@/ui/useFileUrl'
import { PickImage } from './ProfileImages'
import { Section } from './Section'
import { SectionsEditor } from './SectionsEditor'

const IDEAS = ['who', 'style', 'work', 'tools', 'rules'] as const
const TERMS = ['general', 'draw', 'revisions', 'payments', 'times', 'use', 'refunds', 'contact'] as const

/** The "About me" page of the public site. Texts wait for "Save changes", the picture does not. */
export function AboutSection({ value: p, onChange }: { value: ArtistProfile; onChange: (p: ArtistProfile) => void }) {
  const { t } = useT()
  const imageId = useLiveQuery(() => getArtistProfile().then((x) => x.aboutFileId), [])
  const image = useFileUrl(imageId)
  return (
    <Section icon={BookOpen} title={t('settings.about.title')} description={t('settings.about.description')}>
      <div className="grid gap-5">
        <SectionsEditor value={p.about} ideas={IDEAS.map((x) => t(`settings.about.idea.${x}`))} onChange={(about) => onChange({ ...p, about })} />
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

/** Terms of service: a page of the public site, and a tick before a request can be sent. */
export function TermsSection({ value: p, onChange }: { value: ArtistProfile; onChange: (p: ArtistProfile) => void }) {
  const { t } = useT()
  return (
    <Section icon={ScrollText} title={t('settings.terms.title')} description={t('settings.terms.description')}>
      <SectionsEditor value={p.terms} ideas={TERMS.map((x) => t(`settings.terms.idea.${x}`))} onChange={(terms) => onChange({ ...p, terms })} />
    </Section>
  )
}

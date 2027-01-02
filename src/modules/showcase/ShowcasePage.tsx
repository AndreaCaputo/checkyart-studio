import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Copy, ExternalLink, Eye, Globe, KeyRound, ListChecks, Signature, UploadCloud, UserRound } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { checkTarget, parseRepo, PublishError } from '@/lib/githubPublish'
import { copyText } from '@/lib/clipboard'
import { canPublish, SITE_URL, STRENGTHS } from '@/lib/showcase'
import { formatEUR } from '@/lib/pricing'
import { Section } from '@/modules/settings/Section'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Checkbox, Field, Input } from '@/ui/Field'
import { Tabs } from '@/ui/misc'
import { PageHeader } from '@/ui/PageHeader'
import { useToast } from '@/ui/Toast'
import { buildFromDb, forgetConnection, getChoices, getConnection, getPublished, ImageProblem, publish, saveChoices, saveConnection, toggleService, useProgress, type Connection } from './store'
import { useSignedCopy } from './ShowcasePreview'

function useErrorText() {
  const { t } = useT()
  return (e: unknown) => {
    if (e instanceof ImageProblem) return t('showcase.error.image', { name: e.message })
    if (e instanceof PublishError && e.problem !== 'unknown') return t(`showcase.error.${e.problem}`)
    return t('showcase.error.unknown', { message: (e as Error).message })
  }
}

export function ShowcasePage() {
  const { t, tp, locale } = useT()
  const toast = useToast()
  const errorText = useErrorText()
  const built = useLiveQuery(buildFromDb, [])
  const published = useLiveQuery(getPublished, [], null)
  const progress = useProgress()
  const [connection, setConnection] = useState(getConnection)
  const [asking, setAsking] = useState<'publish' | 'replace'>()

  async function run(replace = false) {
    setAsking(undefined)
    if (!connection) return
    try {
      if (await publish(connection, replace)) toast(t('showcase.done'))
    } catch (e) {
      if (e instanceof PublishError && e.problem === 'otherDevice') setAsking('replace')
      else toast(errorText(e), 'error')
    }
  }
  const state = !published ? 'never' : published.key === built?.key ? 'same' : 'changes'

  return (
    <div>
      <PageHeader
        eyebrow={t('showcase.eyebrow')}
        title={t('showcase.title')}
        description={t('showcase.description')}
        actions={
          <Link to="/showcase/preview" className="inline-flex h-11 items-center gap-2 rounded-full bg-lavender-light px-4 text-sm font-semibold text-deep-purple hover:bg-lavender">
            <Eye className="size-4" /> {t('showcase.asClient')}
          </Link>
        }
      />
      {built && published !== null && (
        <section className="card mb-6 grid gap-3 p-5 sm:p-6" aria-live="polite">
          {progress ? (
            <>
              <p className="font-semibold">{progress.total ? t('showcase.progress.images', progress) : t('showcase.progress.check')}</p>
              <progress className="h-2 w-full accent-deep-purple" value={progress.total ? progress.done : undefined} max={progress.total || 1} />
              <p className="text-sm text-ink-soft">{t('showcase.progress.keep')}</p>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-semibold">{t(`showcase.state.${state}`)}</p>
                <p className="text-sm text-ink-soft">
                  {tp('showcase.state.works', built.data.works.length)} · {tp('showcase.state.services', built.data.services.length)}
                  {published && ` · ${t('showcase.state.last', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(published.at)) })}`}
                </p>
                {!connection && <p className="mt-1 text-sm">{t('showcase.state.connect')}</p>}
              </div>
              <Button icon={<UploadCloud className="size-4" />} disabled={!connection} onClick={() => setAsking('publish')}>{t('showcase.publish')}</Button>
            </div>
          )}
        </section>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <SiteCard />
        <ServicesCard />
        <SignatureCard />
        <GithubCard connection={connection} onChange={setConnection} busy={!!progress} />
      </div>
      <ConfirmDialog open={asking === 'publish'} title={t('showcase.confirm.title')} confirmLabel={t('showcase.publish')} onConfirm={() => void run()} onCancel={() => setAsking(undefined)}>
        {t('showcase.confirm.body')}
      </ConfirmDialog>
      <ConfirmDialog open={asking === 'replace'} danger title={t('showcase.replace.title')} confirmLabel={t('showcase.replace.action')} onConfirm={() => void run(true)} onCancel={() => setAsking(undefined)}>
        {t('showcase.replace.body')}
      </ConfirmDialog>
    </div>
  )
}

/** The address to share, and the way to the profile clients see. */
function SiteCard() {
  const { t } = useT()
  const toast = useToast()
  const copy = async () => {
    const ok = await copyText(SITE_URL)
    toast(t(ok ? 'showcase.site.copied' : 'showcase.site.copyFailed'), ok ? undefined : 'error')
  }
  return (
    <Section icon={Globe} title={t('showcase.site.title')} description={t('showcase.site.description')}>
      <div className="grid justify-items-start gap-4">
        <a href={SITE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center gap-2 break-all font-semibold text-deep-purple underline underline-offset-4">
          {SITE_URL.replace('https://', '')} <ExternalLink className="size-4 shrink-0" aria-hidden />
        </a>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Copy className="size-4" />} onClick={() => void copy()}>{t('showcase.site.copy')}</Button>
          <Link to="/settings?tab=profile" className="inline-flex h-11 items-center gap-2 rounded-full bg-lavender-light px-4 text-sm font-semibold text-deep-purple hover:bg-lavender">
            <UserRound className="size-4" /> {t('showcase.site.edit')}
          </Link>
        </div>
      </div>
    </Section>
  )
}

function ServicesCard() {
  const { t, tp } = useT()
  const services = useLiveQuery(async () => (await db.services.orderBy('sortOrder').toArray()).filter(canPublish), [])
  const choices = useLiveQuery(getChoices, [])
  if (!services || !choices) return null
  const { serviceIds } = choices
  return (
    <Section icon={ListChecks} title={t('showcase.services.title')} description={t('showcase.services.description')}>
      <div className="grid gap-2">
        {!services.length && <p className="text-sm text-ink-soft">{t('showcase.services.empty')}</p>}
        {services.map((s) => (
          <Checkbox
            key={s.id}
            label={s.name}
            description={[tp('showcase.services.designs', s.catalogItemIds.length), s.price !== undefined ? formatEUR(s.price) : ''].filter(Boolean).join(' · ')}
            checked={serviceIds.includes(s.id)}
            onChange={(on) => void toggleService(s.id, on)}
          />
        ))}
        <p className="mt-2 text-xs text-ink-soft">{t('showcase.services.works')}</p>
      </div>
    </Section>
  )
}

function SignatureCard() {
  const { t } = useT()
  const mark = useLiveQuery(getChoices, [])?.watermark
  const sample = useLiveQuery(async () => (await db.portfolio.orderBy('sortOrder').toArray()).find((w) => w.visible)?.fileId, [])
  const url = useSignedCopy(sample ? { fileId: sample, size: 's' } : undefined, mark)
  const [text, setText] = useState<string>()
  // Saved shortly after the last key: every change draws the sample again.
  useEffect(() => {
    if (text === undefined) return
    const timer = setTimeout(() => void saveChoices({ text }), 400)
    return () => {
      clearTimeout(timer)
    }
  }, [text])
  if (!mark) return null
  return (
    <Section icon={Signature} title={t('showcase.mark.title')} description={t('showcase.mark.description')}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="grid content-start gap-4">
          <Field label={t('showcase.mark.text')}>
            <Input value={text ?? mark.text} maxLength={40} onChange={(e) => setText(e.target.value)} onBlur={() => text !== undefined && void saveChoices({ text })} />
          </Field>
          <Field group label={t('showcase.mark.strength')}>
            <div><Tabs value={mark.strength} onChange={(strength) => void saveChoices({ strength })} options={STRENGTHS.map((s) => ({ value: s, label: t(`showcase.mark.${s}`) }))} /></div>
          </Field>
          <p className="text-xs text-ink-soft">{t('showcase.mark.note')}</p>
        </div>
        <div className="grid aspect-square place-items-center overflow-hidden rounded-2xl bg-lavender-light">
          {url ? <img src={url} alt={t('showcase.mark.preview')} className="size-full object-contain" /> : !sample && <p className="p-6 text-center text-sm text-ink-soft">{t('showcase.mark.noImage')}</p>}
        </div>
      </div>
    </Section>
  )
}

function GithubCard({ connection, onChange, busy }: { connection?: Connection; onChange: (c: Connection | undefined) => void; busy: boolean }) {
  const { t } = useT()
  const errorText = useErrorText()
  const [repo, setRepo] = useState('')
  const [branch, setBranch] = useState('main')
  const [token, setToken] = useState('')
  const [error, setError] = useState<string>()
  const [checking, setChecking] = useState(false)

  async function connect() {
    const name = parseRepo(repo)
    if (!name || !token.trim()) return setError(t('showcase.error.fields'))
    setError(undefined)
    setChecking(true)
    try {
      const target = { repo: name, branch: branch.trim() || 'main', token: token.trim() }
      const next = { ...target, ...(await checkTarget(target)) }
      saveConnection(next)
      setToken('')
      onChange(next)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setChecking(false)
    }
  }

  return (
    <Section icon={KeyRound} title={t('showcase.github.title')} description={t('showcase.github.description')}>
      {connection ? (
        <div className="grid justify-items-start gap-3">
          <p className="break-all text-sm font-semibold">{t('showcase.github.connected', { repo: connection.repo })}</p>
          {!connection.private && <p className="rounded-xl bg-butter px-4 py-3 text-sm text-butter-ink">{t('showcase.github.public')}</p>}
          <p className="text-xs text-ink-soft">{t('showcase.github.history')}</p>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              forgetConnection()
              onChange(undefined)
            }}
          >
            {t('showcase.github.disconnect')}
          </Button>
        </div>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void connect()
          }}
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <Field label={t('showcase.github.repo')} hint={t('showcase.github.repoHint')}>
              <Input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="name/checkyart" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
            </Field>
            <Field label={t('showcase.github.branch')}>
              <Input value={branch} onChange={(e) => setBranch(e.target.value)} autoCapitalize="none" spellCheck={false} />
            </Field>
          </div>
          <Field label={t('showcase.github.token')} hint={t('showcase.github.tokenHint')}>
            <Input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
          </Field>
          {error && <p role="alert" className="text-sm font-medium text-rose-ink">{error}</p>}
          <Button type="submit" className="justify-self-start" disabled={checking}>{t(checking ? 'showcase.github.checking' : 'showcase.github.connect')}</Button>
        </form>
      )}
    </Section>
  )
}

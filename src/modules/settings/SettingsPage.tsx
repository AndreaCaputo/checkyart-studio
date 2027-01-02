import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { BadgeEuro, Check, Download, FileOutput, HardDrive, Hash, Info, LayoutGrid, Palette, ShieldCheck, Upload } from 'lucide-react'
import { useBackup } from '@/app/useBackup'
import {
  APP_VERSION,
  BackupError,
  parseBackupFile,
  requestPersistentStorage,
  restoreBackup,
  storageEstimate,
  summarizeBackup,
  type BackupDocument,
} from '@/db/backup'
import { db } from '@/db/db'
import { getLanguage, getLastBackup } from '@/db/settings'
import { PLATFORMS, PLATFORM_LABEL, type CodePrefixes } from '@/db/types'
import { setLang, t, useT, type TKey } from '@/i18n'
import { formatBytes, formatDate } from '@/lib/download'
import { formatEUR } from '@/lib/pricing'
import { ExportFormatsManager } from '@/modules/export/ExportFormatsManager'
import { TemplatePresetsManager, useTemplatePresets } from '@/modules/templates/TemplatePresetsManager'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Input } from '@/ui/Field'
import { PageHeader } from '@/ui/PageHeader'
import { StickyTabs } from '@/ui/StickyTabs'
import { useToast } from '@/ui/Toast'
import { AppearanceSection } from './AppearanceSection'
import { carryDrafts, useCodesDraft, useFormatsDraft, usePricingDraft, useProfileDraft, type Draft } from './drafts'
import { LanguageSection } from './LanguageSection'
import { PaletteLibrary } from './PaletteLibrary'
import { AboutSection, TermsSection } from './AboutSettings'
import { ProfileCard } from './ProfileCard'
import { validatePricing } from './profileLogic'
import { ArtistProfileSection, PricingRulesSection } from './ProfileSettings'
import { FoldSection } from './Section'

const COUNT_KEYS: Record<string, TKey> = {
  clients: 'settings.count.clients',
  orders: 'settings.count.orders',
  catalogItems: 'settings.count.catalogItems',
  services: 'settings.count.services',
  templates: 'settings.count.templates',
  presets: 'settings.count.presets',
  files: 'settings.count.files',
  settings: 'settings.count.settings',
  counters: 'settings.count.counters',
  sliceSets: 'settings.count.sliceSets',
  palettes: 'settings.count.palettes',
  portfolio: 'settings.count.portfolio',
}

/** Label for a backup count; read at call time so it follows the language. */
const countLabel = (k: string): string => (COUNT_KEYS[k] ? t(COUNT_KEYS[k]) : k)

interface Fold {
  open: boolean
  onToggle: () => void
}

function BackupSection({ open, onToggle, onRestored }: Fold & { onRestored: () => void }) {
  const { t, locale } = useT()
  const toast = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const { run: doExport, exporting } = useBackup()
  const last = useLiveQuery(async () => (await getLastBackup()) ?? null, [])
  const [pending, setPending] = useState<BackupDocument | null>(null)
  const [restoring, setRestoring] = useState(false)

  async function onPick(file: File | undefined) {
    if (!file) return
    try {
      setPending(await parseBackupFile(file))
    } catch (e) {
      toast(e instanceof BackupError ? e.message : t('settings.backup.invalidFile', { message: (e as Error).message }), 'error')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  async function doRestore() {
    if (!pending) return
    setRestoring(true)
    try {
      await restoreBackup(pending)
      setLang(await getLanguage()) // the backup may carry another language
      toast(t('settings.backup.restored'))
      setPending(null)
      onRestored()
    } catch (e) {
      toast(t('settings.backup.restoreFailed', { message: (e as Error).message }), 'error')
    } finally {
      setRestoring(false)
    }
  }

  const summary = pending && summarizeBackup(pending)
  const lastText =
    last === undefined
      ? ''
      : last
        ? t('settings.backup.last', { date: new Date(last).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' }) })
        : t('settings.backup.lastNever')

  return (
    <FoldSection
      icon={HardDrive}
      title={t('settings.backup.title')}
      description={t('settings.backup.description')}
      summary={lastText}
      open={open}
      onToggle={onToggle}
    >
      <div className="flex flex-wrap gap-2">
        <Button icon={<Download className="size-4" />} onClick={doExport} disabled={exporting}>
          {exporting ? t('settings.backup.preparing') : t('settings.backup.export')}
        </Button>
        <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>
          {t('settings.backup.import')}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => onPick(e.target.files?.[0])}
        />
      </div>
      {lastText && <p className="text-sm mt-3">{lastText}</p>}
      <p className="text-xs text-ink-soft mt-3">
        {t('settings.backup.includes')}
      </p>

      <ConfirmDialog
        open={!!pending}
        title={t('settings.backup.restoreTitle')}
        confirmLabel={t('settings.backup.restoreConfirm')}
        danger
        busy={restoring}
        onCancel={() => setPending(null)}
        onConfirm={doRestore}
      >
        {summary && (
          <>
            <p>
              {t('settings.backup.from')} <strong className="text-ink">{formatDate(summary.exportedAt)}</strong>{' '}
              {t('settings.backup.appVersion', { version: summary.appVersion })}
            </p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1 bg-canvas rounded-xl p-3">
              {Object.entries(summary.counts).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{countLabel(k)}</span>
                  <span className="font-semibold text-ink tabular-nums">{v}</span>
                </li>
              ))}
            </ul>
            <p className="text-rose-ink font-medium">{t('settings.backup.replaceWarning')}</p>
            <button type="button" className="underline text-deep-purple font-semibold" onClick={doExport}>
              {t('settings.backup.downloadFirst')}
            </button>
          </>
        )}
      </ConfirmDialog>
    </FoldSection>
  )
}

function StorageSection({ open, onToggle }: Fold) {
  const { t } = useT()
  const toast = useToast()
  const [info, setInfo] = useState<Awaited<ReturnType<typeof storageEstimate>>>(null)
  const refresh = () => storageEstimate().then(setInfo)
  useEffect(() => {
    refresh()
  }, [])

  return (
    <FoldSection
      icon={ShieldCheck}
      title={t('settings.storage.title')}
      description={t('settings.storage.description')}
      summary={info ? `${t('settings.storage.used')} ${formatBytes(info.usage)}` : t('settings.storage.unavailable')}
      open={open}
      onToggle={onToggle}
    >
      {info ? (
        <div className="space-y-3 text-sm">
          <div className="h-2 rounded-full bg-lavender-light overflow-hidden">
            <div
              className="h-full bg-deep-purple"
              style={{ width: `${Math.max(1, Math.min(100, (info.usage / (info.quota || 1)) * 100))}%` }}
            />
          </div>
          <p className="text-ink-soft">
            {t('settings.storage.used')} <strong className="text-ink">{formatBytes(info.usage)}</strong>{' '}
            {t('settings.storage.outOf', { quota: formatBytes(info.quota) })}
          </p>
          <p>
            {t('settings.storage.persistent')}{' '}
            <strong className={info.persisted ? 'text-mint-ink' : 'text-butter-ink'}>
              {info.persisted ? t('settings.storage.active') : t('settings.storage.inactive')}
            </strong>
          </p>
          {!info.persisted && (
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const ok = await requestPersistentStorage()
                toast(ok ? t('settings.storage.granted') : t('settings.storage.denied'), ok ? 'success' : 'error')
                refresh()
              }}
            >
              {t('settings.storage.request')}
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-ink-soft">{t('settings.storage.unavailable')}</p>
      )}
    </FoldSection>
  )
}

function CodesForm({ value: p, onChange }: { value: CodePrefixes; onChange: (p: CodePrefixes) => void }) {
  const { t } = useT()
  const field = (label: string, value: string, set: (v: string) => void, max = 8) => (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-ink-soft">{label}</span>
      <Input
        value={value}
        maxLength={max}
        onChange={(e) => set(e.target.value.toUpperCase().replace(max === 6 ? /[^A-Z]/g : /[^A-Z0-9-]/g, ''))}
        className="font-mono"
      />
    </label>
  )
  const catalog = (patch: Partial<CodePrefixes['catalog']>) => onChange({ ...p, catalog: { ...p.catalog, ...patch } })
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {field(t('settings.codes.clients'), p.client, (v) => onChange({ ...p, client: v }))}
        {field(t('settings.codes.orders'), p.order, (v) => onChange({ ...p, order: v }))}
        {field(t('settings.codes.template'), p.template, (v) => onChange({ ...p, template: v }))}
        {field(t('settings.codes.services'), p.service, (v) => onChange({ ...p, service: v }))}
      </div>
      <div className="mt-5 rounded-2xl bg-canvas p-4">
        <h3 className="text-sm font-semibold font-sans">{t('settings.codes.defaultsTitle')}</h3>
        <p className="text-xs text-ink-soft mt-1 mb-3">{t('settings.codes.defaultsDescription')}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {field(t('settings.codes.assets'), p.catalog.custom, (v) => catalog({ custom: v }), 6)}
          {field(t('settings.codes.badges'), p.catalog.badge, (v) => catalog({ badge: v }), 6)}
        </div>
      </div>
    </>
  )
}

const TABS = ['profile', 'look', 'pricing', 'export', 'data'] as const
type SettingsTab = (typeof TABS)[number]
type Panel = 'rules' | 'codes' | 'formats' | 'templates' | 'palettes' | 'backup' | 'storage' | 'info'

/** Settings by what you want to do (`/settings?tab=…`). A restored backup starts the page again from the new data. */
export function SettingsPage() {
  const [version, setVersion] = useState(0)
  return <SettingsBody key={version} onRestored={() => setVersion((v) => v + 1)} />
}

function SettingsBody({ onRestored }: { onRestored: () => void }) {
  const { t, tp } = useT()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((x) => x === params.get('tab')) ?? 'profile'
  const setTab = (x: SettingsTab) => setParams({ tab: x }, { replace: true })
  const [open, setOpen] = useState<Panel[]>(() => (params.get('open') === 'formats' ? ['backup', 'formats'] : ['backup']))
  const [saving, setSaving] = useState(false)
  const fold = (k: Panel): Fold => ({
    open: open.includes(k),
    onToggle: () => setOpen((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k])),
  })

  const profile = useProfileDraft()
  const pricing = usePricingDraft()
  const codes = useCodesDraft()
  const formats = useFormatsDraft()
  const drafts: { tab: SettingsTab; panel?: Panel; draft: Draft }[] = [
    { tab: 'profile', draft: profile.draft },
    { tab: 'pricing', panel: 'rules', draft: pricing.draft },
    { tab: 'pricing', panel: 'codes', draft: codes.draft },
    { tab: 'export', panel: 'formats', draft: formats.draft },
  ]
  const changed = drafts.filter((d) => d.draft.dirty)
  const dirty = changed.length > 0
  const changedTabs = TABS.filter((x) => changed.some((d) => d.tab === x))

  const templates = useTemplatePresets()
  const palettes = useLiveQuery(() => db.palettes.count(), [])

  useEffect(() => carryDrafts({}), [])
  const carry = () =>
    carryDrafts({
      profile: profile.draft.dirty ? profile.value! : undefined,
      pricing: pricing.draft.dirty ? pricing.value! : undefined,
      codes: codes.draft.dirty ? codes.value! : undefined,
      formats: formats.edits,
    })

  // Reloading or closing the page with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [dirty])

  async function save() {
    setSaving(true)
    try {
      // Check everything first: either all the changes are saved or none.
      for (const d of changed) {
        const error = await d.draft.check()
        if (!error) continue
        toast(error, 'error')
        setTab(d.tab)
        const { panel } = d
        if (panel) setOpen((o) => (o.includes(panel) ? o : [...o, panel]))
        return
      }
      for (const d of changed) await d.draft.save()
      toast(t('settings.save.done'))
    } catch (e) {
      toast(t('settings.save.failed', { message: (e as Error).message }), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (!profile.value || !pricing.value || !codes.value) return <p className="text-sm text-ink-soft">{t('common.loading')}</p>
  const r = pricing.value
  const c = codes.value

  return (
    <>
      <PageHeader eyebrow={t('settings.page.eyebrow')} title={t('settings.page.title')} />
      <StickyTabs
        className="-mx-4 mb-6 bg-canvas px-1 sm:-mx-6 sm:px-3"
        label={t('settings.page.tabs')}
        value={tab}
        onChange={setTab}
        tabs={TABS.map((x) => ({
          value: x,
          label: (
            <>
              {t(`settings.tab.${x}`)}
              {changedTabs.includes(x) && <span className="size-2 rounded-full bg-deep-purple" role="img" aria-label={t('settings.save.unsaved')} />}
            </>
          ),
        }))}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]" inert={saving}>
        <div className={`${tab === 'profile' ? '' : 'hidden'} lg:sticky lg:top-36 lg:block`}>
          <ProfileCard profile={profile.value} onEdit={tab === 'profile' ? undefined : () => setTab('profile')} />
        </div>
        <div className="grid min-w-0 gap-4">
          {tab === 'profile' && (
            <>
              <ArtistProfileSection value={profile.value} onChange={profile.set} />
              <AboutSection value={profile.value} onChange={profile.set} />
              <TermsSection value={profile.value} onChange={profile.set} />
            </>
          )}
          {tab === 'look' && (
            <>
              <AppearanceSection />
              <LanguageSection onBeforeSwitch={carry} onFailed={() => carryDrafts({})} />
            </>
          )}
          {tab === 'pricing' && (
            <>
              <FoldSection
                icon={BadgeEuro}
                title={t('settings.pricing.title')}
                description={t('settings.pricing.description')}
                summary={validatePricing(r) ?? t('settings.pricing.summary', { commercial: r.commercialPct, nda: formatEUR(r.ndaFee), week: r.rushPct.week, express: r.rushPct.express })}
                {...fold('rules')}
              >
                <PricingRulesSection value={r} onChange={pricing.set} />
              </FoldSection>
              <FoldSection
                icon={Hash}
                title={t('settings.codes.title')}
                description={t('settings.codes.description')}
                summary={[c.client, c.order, c.template, c.service, c.catalog.custom, c.catalog.badge].join(' · ')}
                {...fold('codes')}
              >
                <CodesForm value={c} onChange={codes.set} />
              </FoldSection>
            </>
          )}
          {tab === 'export' && (
            <>
              <FoldSection
                icon={FileOutput}
                title={t('settings.page.exportFormats')}
                description={t('settings.page.exportFormatsDescription')}
                summary={PLATFORMS.map((p) => PLATFORM_LABEL[p]).join(' · ')}
                {...fold('formats')}
              >
                <ExportFormatsManager formats={formats} />
              </FoldSection>
              <FoldSection
                icon={LayoutGrid}
                title={t('settings.page.templatePresets')}
                description={t('settings.page.templatePresetsDescription')}
                summary={templates && tp('settings.page.templatePresetsCount', templates.length)}
                {...fold('templates')}
              >
                <TemplatePresetsManager />
              </FoldSection>
              <FoldSection
                icon={Palette}
                title={t('settings.page.paletteLibrary')}
                description={t('settings.page.paletteLibraryDescription')}
                summary={palettes !== undefined && tp('settings.page.paletteCount', palettes)}
                {...fold('palettes')}
              >
                <PaletteLibrary />
              </FoldSection>
            </>
          )}
          {tab === 'data' && (
            <>
              <BackupSection {...fold('backup')} onRestored={onRestored} />
              <StorageSection {...fold('storage')} />
              <FoldSection icon={Info} title={t('settings.info.title')} summary={`${t('settings.info.version')} ${APP_VERSION}`} {...fold('info')}>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                  <dt className="text-ink-soft">{t('settings.info.version')}</dt>
                  <dd className="font-semibold">
                    {APP_VERSION} ·{' '}
                    <Link to="/novita" className="text-deep-purple underline">
                      {t('settings.info.whatsNew')}
                    </Link>
                  </dd>
                  <dt className="text-ink-soft">{t('settings.info.phase')}</dt>
                  <dd>{t('settings.info.phaseValue')}</dd>
                  <dt className="text-ink-soft">{t('settings.info.database')}</dt>
                  <dd>{t('settings.info.databaseValue')}</dd>
                  <dt className="text-ink-soft">{t('settings.info.sync')}</dt>
                  <dd>{t('settings.info.syncValue')}</dd>
                </dl>
              </FoldSection>
            </>
          )}
        </div>
      </div>

      {dirty && (
        <div role="status" className="sticky bottom-24 z-20 mt-5 card flex flex-wrap items-center justify-end gap-2 px-4 py-3 md:bottom-4">
          <p className="basis-full text-sm sm:flex-1 sm:basis-0">
            <span className="block font-semibold">{t('settings.save.unsaved')}</span>
            <span className="block text-ink-soft">{changedTabs.map((x) => t(`settings.tab.${x}`)).join(', ')}</span>
          </p>
          <Button variant="ghost" disabled={saving} onClick={() => changed.forEach((d) => d.draft.reset())}>
            {t('common.cancel')}
          </Button>
          <Button disabled={saving} icon={<Check className="size-4" />} onClick={() => void save()}>
            {t('settings.save.action')}
          </Button>
        </div>
      )}
    </>
  )
}

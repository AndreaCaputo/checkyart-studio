import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Download, Upload, HardDrive, Hash, Info, ShieldCheck, Palette, LayoutGrid, FileOutput } from 'lucide-react'
import { PaletteLibrary } from './PaletteLibrary'
import { Section } from './Section'
import { LanguageSection } from './LanguageSection'
import { getLanguage, getLastBackup } from '@/db/settings'
import { useBackup } from '@/app/useBackup'
import { setLang } from '@/i18n'
import { ArtistProfileSection, PricingRulesSection } from './ProfileSettings'
import { AppearanceSection } from './AppearanceSection'
import { TemplatePresetsManager } from '@/modules/templates/TemplatePresetsManager'
import { ExportFormatsManager } from '@/modules/export/ExportFormatsManager'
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
import { getCodePrefixes, setCodePrefixes, PREFIX_RE } from '@/db/codes'
import { CATEGORY_LABEL, type Category, type CodePrefixes } from '@/db/types'
import { formatBytes, formatDate } from '@/lib/download'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { PageHeader } from '@/ui/PageHeader'
import { useToast } from '@/ui/Toast'
import { t, useT, type TKey } from '@/i18n'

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

function BackupSection() {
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
    } catch (e) {
      toast(t('settings.backup.restoreFailed', { message: (e as Error).message }), 'error')
    } finally {
      setRestoring(false)
    }
  }

  const summary = pending && summarizeBackup(pending)

  return (
    <Section
      icon={HardDrive}
      title={t('settings.backup.title')}
      description={t('settings.backup.description')}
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
      {last !== undefined && (
        <p className="text-sm mt-3">
          {last ? t('settings.backup.last', { date: new Date(last).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' }) }) : t('settings.backup.lastNever')}
        </p>
      )}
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
    </Section>
  )
}

function StorageSection() {
  const { t } = useT()
  const toast = useToast()
  const [info, setInfo] = useState<Awaited<ReturnType<typeof storageEstimate>>>(null)
  const refresh = () => storageEstimate().then(setInfo)
  useEffect(() => {
    refresh()
  }, [])

  return (
    <Section
      icon={ShieldCheck}
      title={t('settings.storage.title')}
      description={t('settings.storage.description')}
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
    </Section>
  )
}

function CodesSection() {
  const { t } = useT()
  const toast = useToast()
  const [p, setP] = useState<CodePrefixes | null>(null)
  const services = useLiveQuery(() => db.services.toArray(), [])
  useEffect(() => {
    getCodePrefixes().then(setP)
  }, [])
  if (!p) return null

  const field = (label: string, value: string, onChange: (v: string) => void) => (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-ink-soft">{label}</span>
      <input
        value={value}
        maxLength={8}
        onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
        className="h-11 w-full min-w-0 rounded-xl border border-line bg-canvas px-3 font-mono focus:border-deep-purple outline-none"
      />
    </label>
  )

  return (
    <Section
      icon={Hash}
      title={t('settings.codes.title')}
      description={t('settings.codes.description')}
    >
      <div className="grid grid-cols-2 gap-3">
        {field(t('settings.codes.clients'), p.client, (v) => setP({ ...p, client: v }))}
        {field(t('settings.codes.orders'), p.order, (v) => setP({ ...p, order: v }))}
        {field(t('settings.codes.template'), p.template, (v) => setP({ ...p, template: v }))}
        {field(t('settings.codes.services'), p.service, (v) => setP({ ...p, service: v }))}
      </div>
      <div className="mt-5 rounded-2xl bg-canvas p-4">
        <h3 className="text-sm font-semibold font-sans">{t('settings.codes.defaultsTitle')}</h3>
        <p className="text-xs text-ink-soft mt-1 mb-3">{t('settings.codes.defaultsDescription')}</p>
        <div className="grid grid-cols-3 gap-3">
          {(Object.keys(p.catalog) as Category[]).map((c) => (
            <Fragment key={c}>{field(CATEGORY_LABEL[c], p.catalog[c], (v) => setP({ ...p, catalog: { ...p.catalog, [c]: v } }))}</Fragment>
          ))}
        </div>
      </div>
      <Button
        className="mt-4"
        size="sm"
        onClick={async () => {
          const all = [p.client, p.order, p.template, p.service, ...Object.values(p.catalog)]
          if (all.some((x) => !x)) return toast(t('settings.codes.emptyPrefix'), 'error')
          // Default asset prefixes produce real asset codes: same rules as a service prefix.
          // (Only custom/badge are used for codes; the YCH one is just a suggestion for new services.)
          for (const [k, x] of Object.entries(p.catalog)) {
            if (!PREFIX_RE.test(x)) return toast(t('settings.codes.invalidPrefix', { prefix: x }), 'error')
            if (k === 'ych') continue
            const clash = services?.find((s) => s.status !== 'archived' && s.prefix === x)
            if (clash) return toast(t('settings.codes.clash', { prefix: x, name: clash.name }), 'error')
          }
          await setCodePrefixes(p)
          toast(t('settings.codes.saved'))
        }}
      >
        {t('settings.codes.save')}
      </Button>
    </Section>
  )
}

export function SettingsPage() {
  const { t } = useT()
  return (
    <>
      <PageHeader eyebrow={t('settings.page.eyebrow')} title={t('settings.page.title')} description={t('settings.page.description')} />
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <AppearanceSection />
        <LanguageSection />
        <ArtistProfileSection />
        <PricingRulesSection />
        <BackupSection />
        <StorageSection />
        <CodesSection />
        <Section icon={FileOutput} title={t('settings.page.exportFormats')} description={t('settings.page.exportFormatsDescription')}>
          <ExportFormatsManager />
        </Section>
        <Section icon={LayoutGrid} title={t('settings.page.templatePresets')} description={t('settings.page.templatePresetsDescription')}>
          <TemplatePresetsManager />
        </Section>
        <Section icon={Palette} title={t('settings.page.paletteLibrary')} description={t('settings.page.paletteLibraryDescription')}>
          <PaletteLibrary />
        </Section>
        <Section icon={Info} title={t('settings.info.title')}>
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
        </Section>
      </div>
    </>
  )
}

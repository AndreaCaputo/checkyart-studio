import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Download, Upload, HardDrive, Hash, Info, ShieldCheck, Palette, LayoutGrid, FileOutput } from 'lucide-react'
import { PaletteLibrary } from './PaletteLibrary'
import { Section } from './Section'
import { LanguageSection } from './LanguageSection'
import { getLanguage } from '@/db/settings'
import { setLang } from '@/i18n'
import { ArtistProfileSection, PricingRulesSection } from './ProfileSettings'
import { TemplatePresetsManager } from '@/modules/templates/TemplatePresetsManager'
import { ExportFormatsManager } from '@/modules/export/ExportFormatsManager'
import {
  APP_VERSION,
  BackupError,
  backupFileName,
  exportBackup,
  parseBackupFile,
  requestPersistentStorage,
  restoreBackup,
  storageEstimate,
  summarizeBackup,
  type BackupDocument,
} from '@/db/backup'
import { getCodePrefixes, setCodePrefixes, PREFIX_RE } from '@/db/codes'
import { CATEGORY_LABEL, type Category, type CodePrefixes } from '@/db/types'
import { downloadBlob, formatBytes, formatDate } from '@/lib/download'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { PageHeader } from '@/ui/PageHeader'
import { useToast } from '@/ui/Toast'

const COUNT_LABEL: Record<string, string> = {
  clients: 'Clienti',
  orders: 'Ordini',
  catalogItems: 'Asset catalogo',
  services: 'Servizi',
  templates: 'Template',
  presets: 'Preset',
  files: 'File e immagini',
  settings: 'Impostazioni',
  counters: 'Contatori codici',
  sliceSets: 'Sessioni di ritaglio',
  palettes: 'Palette in libreria',
}

function BackupSection() {
  const toast = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const [exporting, setExporting] = useState(false)
  const [pending, setPending] = useState<BackupDocument | null>(null)
  const [restoring, setRestoring] = useState(false)

  async function doExport() {
    setExporting(true)
    try {
      const blob = await exportBackup()
      downloadBlob(blob, backupFileName())
      toast(`Backup esportato (${formatBytes(blob.size)}).`)
    } catch (e) {
      toast(`Export non riuscito: ${(e as Error).message}`, 'error')
    } finally {
      setExporting(false)
    }
  }

  async function onPick(file: File | undefined) {
    if (!file) return
    try {
      setPending(await parseBackupFile(file))
    } catch (e) {
      toast(e instanceof BackupError ? e.message : `File non valido: ${(e as Error).message}`, 'error')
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
      toast('Backup ripristinato. Tutti i dati sono stati sostituiti.')
      setPending(null)
    } catch (e) {
      toast(`Ripristino annullato, i dati attuali non sono stati modificati. (${(e as Error).message})`, 'error')
    } finally {
      setRestoring(false)
    }
  }

  const summary = pending && summarizeBackup(pending)

  return (
    <Section
      icon={HardDrive}
      title="Backup & Restore"
      description="I dati restano solo su questo dispositivo. Per spostarli su un altro (PC ↔ iPad) esporta il backup e importalo lì: non c'è sincronizzazione automatica."
    >
      <div className="flex flex-wrap gap-2">
        <Button icon={<Download className="size-4" />} onClick={doExport} disabled={exporting}>
          {exporting ? 'Preparazione…' : 'Export Full Backup JSON'}
        </Button>
        <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>
          Import Backup JSON
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => onPick(e.target.files?.[0])}
        />
      </div>
      <p className="text-xs text-ink-soft mt-3">
        Il backup include clienti, ordini, catalogo, immagini, palette, template, preset e impostazioni.
      </p>

      <ConfirmDialog
        open={!!pending}
        title="Ripristinare questo backup?"
        confirmLabel="Sostituisci tutti i dati"
        danger
        busy={restoring}
        onCancel={() => setPending(null)}
        onConfirm={doRestore}
      >
        {summary && (
          <>
            <p>
              Backup del <strong className="text-ink">{formatDate(summary.exportedAt)}</strong> (app v
              {summary.appVersion}). Contiene:
            </p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1 bg-canvas rounded-xl p-3">
              {Object.entries(summary.counts).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{COUNT_LABEL[k] ?? k}</span>
                  <span className="font-semibold text-ink tabular-nums">{v}</span>
                </li>
              ))}
            </ul>
            <p className="text-rose-ink font-medium">
              Tutti i dati attualmente su questo dispositivo verranno sostituiti. Se non ne hai una copia, annulla
              ed esporta prima un backup.
            </p>
            <button type="button" className="underline text-deep-purple font-semibold" onClick={doExport}>
              Scarica prima un backup dei dati attuali
            </button>
          </>
        )}
      </ConfirmDialog>
    </Section>
  )
}

function StorageSection() {
  const toast = useToast()
  const [info, setInfo] = useState<Awaited<ReturnType<typeof storageEstimate>>>(null)
  const refresh = () => storageEstimate().then(setInfo)
  useEffect(() => {
    refresh()
  }, [])

  return (
    <Section
      icon={ShieldCheck}
      title="Archiviazione locale"
      description="Su Safari/iPad il browser può liberare spazio dei siti poco usati: installa l'app sulla Home e fai backup regolari."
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
            Usati <strong className="text-ink">{formatBytes(info.usage)}</strong> su circa {formatBytes(info.quota)}{' '}
            disponibili.
          </p>
          <p>
            Archiviazione persistente:{' '}
            <strong className={info.persisted ? 'text-mint-ink' : 'text-butter-ink'}>
              {info.persisted ? 'attiva' : 'non attiva'}
            </strong>
          </p>
          {!info.persisted && (
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const ok = await requestPersistentStorage()
                toast(ok ? 'Archiviazione persistente attivata.' : 'Il browser non ha concesso la persistenza.', ok ? 'success' : 'error')
                refresh()
              }}
            >
              Richiedi archiviazione persistente
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-ink-soft">Informazioni sullo spazio non disponibili in questo browser.</p>
      )}
    </Section>
  )
}

function CodesSection() {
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
      title="Codici progressivi"
      description="Prefissi dei codici generati automaticamente. Cambiare un prefisso avvia una nuova numerazione, senza toccare i codici esistenti."
    >
      <div className="grid grid-cols-2 gap-3">
        {field('Clienti', p.client, (v) => setP({ ...p, client: v }))}
        {field('Ordini', p.order, (v) => setP({ ...p, order: v }))}
        {field('Template', p.template, (v) => setP({ ...p, template: v }))}
        {field('Servizi', p.service, (v) => setP({ ...p, service: v }))}
      </div>
      <div className="mt-5 rounded-2xl bg-canvas p-4">
        <h3 className="text-sm font-semibold font-sans">Prefissi di default per asset senza servizio</h3>
        <p className="text-xs text-ink-soft mt-1 mb-3">
          Il codice di un asset usa il prefisso del suo servizio (si imposta in Catalog → servizio, es. YSU001). Questi
          prefissi valgono solo per gli asset non collegati a nessun servizio e come suggerimento per i nuovi servizi.
        </p>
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
          if (all.some((x) => !x)) return toast('Nessun prefisso può essere vuoto.', 'error')
          // Default asset prefixes produce real asset codes: same rules as a service prefix.
          // (Only custom/badge are used for codes; the YCH one is just a suggestion for new services.)
          for (const [k, x] of Object.entries(p.catalog)) {
            if (!PREFIX_RE.test(x)) return toast(`${x}: servono 2–6 lettere maiuscole (es. CST).`, 'error')
            if (k === 'ych') continue
            const clash = services?.find((s) => s.status !== 'archived' && s.prefix === x)
            if (clash) return toast(`Il prefisso ${x} è già usato dal servizio "${clash.name}".`, 'error')
          }
          await setCodePrefixes(p)
          toast('Prefissi salvati.')
        }}
      >
        Salva prefissi
      </Button>
    </Section>
  )
}

export function SettingsPage() {
  return (
    <>
      <PageHeader eyebrow="Settings" title="Dati & impostazioni" description="Profilo, regole di prezzo, backup e configurazione dell'app." />
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <LanguageSection />
        <ArtistProfileSection />
        <PricingRulesSection />
        <BackupSection />
        <StorageSection />
        <CodesSection />
        <Section icon={FileOutput} title="Formati di esportazione" description="Dimensioni per piattaforma e tipo di asset. Modificabili se le piattaforme cambiano le specifiche.">
          <ExportFormatsManager />
        </Section>
        <Section icon={LayoutGrid} title="Preset dei template" description="Impostazioni salvate del Template Generator.">
          <TemplatePresetsManager />
        </Section>
        <Section icon={Palette} title="Libreria palette" description="Palette riutilizzabili tra le commissioni.">
          <PaletteLibrary />
        </Section>
        <Section icon={Info} title="Informazioni applicazione">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-soft">Versione</dt>
            <dd className="font-semibold">
              {APP_VERSION} ·{' '}
              <Link to="/novita" className="text-deep-purple underline">
                Novità
              </Link>
            </dd>
            <dt className="text-ink-soft">Fase</dt>
            <dd>1 · Artist Workspace (solo locale, nessun account)</dd>
            <dt className="text-ink-soft">Database</dt>
            <dd>IndexedDB su questo dispositivo</dd>
            <dt className="text-ink-soft">Sincronizzazione</dt>
            <dd>Manuale, tramite export/import del backup</dd>
          </dl>
        </Section>
      </div>
    </>
  )
}

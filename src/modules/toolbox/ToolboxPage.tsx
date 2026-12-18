import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Download, LayoutGrid, Scissors, Sparkles } from 'lucide-react'
import type { ComponentType } from 'react'
import { db } from '@/db/db'
import { PageHeader } from '@/ui/PageHeader'

function Tool({
  to,
  step,
  title,
  description,
  icon: Icon,
  tone,
  stat,
}: {
  to: string
  step: string
  title: string
  description: string
  icon: ComponentType<{ className?: string }>
  tone: string
  stat?: string
}) {
  return (
    <Link to={to} className="group card p-6 flex flex-col gap-5 hover:-translate-y-0.5 hover:shadow-lg transition-all">
      <div className="flex items-start justify-between">
        <span className={`grid place-items-center size-14 rounded-3xl ${tone}`}>
          <Icon className="size-7" />
        </span>
        <span className="font-display text-5xl font-semibold text-lavender leading-none">{step}</span>
      </div>
      <div className="flex-1">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <p className="text-sm text-ink-soft mt-1.5">{description}</p>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-ink-soft">{stat}</span>
        <span className="flex items-center gap-1 font-semibold text-deep-purple">
          Apri <ArrowRight className="size-4 group-hover:translate-x-0.5 transition-transform" />
        </span>
      </div>
    </Link>
  )
}

export function ToolboxPage() {
  const stats = useLiveQuery(async () => ({
    templates: await db.templates.count(),
    sets: await db.sliceSets.count(),
    previews: await db.files.where('kind').equals('preview').count(),
    exports: await db.files.where('kind').equals('export').count(),
  }))
  return (
    <>
      <PageHeader
        eyebrow="Toolbox"
        title="Dal disegno al file finito"
        description="Tu disegni, l'app si occupa del resto: tavola per Procreate, ritaglio, formati per piattaforma, pacchetto ZIP e anteprima per il cliente."
      />
      <div className="grid sm:grid-cols-2 gap-4">
        <Tool to="/toolbox/template" step="01" title="Lavender Template Generator" description="Genera la tavola PNG per Procreate, da una commissione o in modalità manuale." icon={LayoutGrid} tone="bg-lavender text-deep-purple" stat={stats ? `${stats.templates} template salvati` : ''} />
        <Tool to="/toolbox/slicer" step="02" title="Auto-Slicer" description="Carica la tavola completata: celle rilevate, emote ritagliate e centrate su sfondo trasparente." icon={Scissors} tone="bg-peach text-peach-ink" stat={stats ? `${stats.sets} sessioni di ritaglio` : ''} />
        <Tool to="/toolbox/export" step="03" title="Export & Packager" description="Dimensioni Twitch, Discord e YouTube, nomi automatici e archivio ZIP ordinato." icon={Download} tone="bg-mint text-mint-ink" stat={stats ? `${stats.exports} pacchetti generati` : ''} />
        <Tool to="/toolbox/preview" step="04" title="Preview Generator" description="Anteprime professionali con logo Checkyart da mostrare al cliente." icon={Sparkles} tone="bg-sky text-sky-ink" stat={stats ? `${stats.previews} anteprime` : ''} />
      </div>
    </>
  )
}

import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Download, LayoutGrid, Scissors, Sparkles } from 'lucide-react'
import type { ComponentType } from 'react'
import { useT } from '@/i18n'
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
  const { t } = useT()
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
          {t('toolbox.open')} <ArrowRight className="size-4 group-hover:translate-x-0.5 transition-transform" />
        </span>
      </div>
    </Link>
  )
}

export function ToolboxPage() {
  const { t, tp } = useT()
  const stats = useLiveQuery(async () => ({
    templates: await db.templates.count(),
    sets: await db.sliceSets.count(),
    previews: await db.files.where('kind').equals('preview').count(),
    exports: await db.files.where('kind').equals('export').count(),
  }))
  return (
    <>
      <PageHeader
        eyebrow={t('toolbox.eyebrow')}
        title={t('toolbox.title')}
        description={t('toolbox.description')}
      />
      <div className="grid sm:grid-cols-2 gap-4">
        <Tool to="/toolbox/template" step="01" title={t('toolbox.template.title')} description={t('toolbox.template.description')} icon={LayoutGrid} tone="bg-lavender text-deep-purple" stat={stats ? tp('toolbox.template.stat', stats.templates) : ''} />
        <Tool to="/toolbox/slicer" step="02" title={t('toolbox.slicer.title')} description={t('toolbox.slicer.description')} icon={Scissors} tone="bg-peach text-peach-ink" stat={stats ? tp('toolbox.slicer.stat', stats.sets) : ''} />
        <Tool to="/toolbox/export" step="03" title={t('toolbox.export.title')} description={t('toolbox.export.description')} icon={Download} tone="bg-mint text-mint-ink" stat={stats ? tp('toolbox.export.stat', stats.exports) : ''} />
        <Tool to="/toolbox/preview" step="04" title={t('toolbox.preview.title')} description={t('toolbox.preview.description')} icon={Sparkles} tone="bg-sky text-sky-ink" stat={stats ? tp('toolbox.preview.stat', stats.previews) : ''} />
      </div>
    </>
  )
}

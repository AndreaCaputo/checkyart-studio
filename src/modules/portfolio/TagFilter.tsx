import { useT } from '@/i18n'

export function TagFilter({ tags, value, onChange }: { tags: string[]; value?: string; onChange: (tag: string | undefined) => void }) {
  const { t } = useT()
  if (!tags.length) return null
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t('portfolio.filterAria')}>
      {[undefined, ...tags].map((x) => (
        <button
          key={x ?? ''}
          type="button"
          aria-pressed={value === x}
          onClick={() => onChange(x)}
          className={`rounded-full px-4 min-h-11 text-sm font-semibold transition-colors ${
            value === x ? 'bg-deep-purple text-on-accent' : 'bg-lavender-light text-deep-purple hover:bg-lavender'
          }`}
        >
          {x ?? t('portfolio.all')}
        </button>
      ))}
    </div>
  )
}

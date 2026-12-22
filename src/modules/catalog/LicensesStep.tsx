import { useT } from '@/i18n'
import { LICENSE_LABEL, type LicenseKey, type ServiceLicense } from '@/db/types'
import { Tag } from '@/ui/misc'
import { AmountInput, StepIntro } from './optionParts'

const HINT: Record<LicenseKey, string> = {
  personal: 'catalog.svc.licPersonal',
  content: 'catalog.svc.licContent',
  merch: 'catalog.svc.licMerch',
}

/** Usage rights offered by this service and their surcharge. Personal is always there. */
export function LicensesStep({ list, onChange }: { list: ServiceLicense[]; onChange: (l: ServiceLicense[]) => void }) {
  const { t } = useT()
  const patch = (key: LicenseKey, p: Partial<ServiceLicense>) => onChange(list.map((l) => (l.key === key ? { ...l, ...p } : l)))
  return (
    <div className="grid gap-4">
      <StepIntro title="Licenses / Usage rights">{t('catalog.svc.licensesIntro')}</StepIntro>
      <ul className="grid gap-2">
        {list.map((l) => (
          <li key={l.key} className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3 sm:p-4 ${l.enabled ? 'border-soft-purple bg-lavender-light/40' : 'border-line'}`}>
            <label className="flex min-w-56 flex-1 cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                role="switch"
                className="mt-0.5 size-6 shrink-0 accent-deep-purple"
                checked={l.enabled}
                disabled={l.key === 'personal'}
                onChange={(e) => patch(l.key, { enabled: e.target.checked })}
              />
              <span>
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {LICENSE_LABEL[l.key]}
                  {l.key === 'personal' && <Tag>{t('catalog.svc.default')}</Tag>}
                  {l.enabled && l.pct === 0 && <Tag tone="mint">{t('catalog.svc.includedInPrice')}</Tag>}
                </span>
                <span className="mt-0.5 block text-xs text-ink-soft">{t(HINT[l.key] as 'catalog.svc.licMerch')}</span>
              </span>
            </label>
            {l.key !== 'personal' && l.enabled && (
              <span className="flex items-center gap-2 text-sm">
                <span className="text-ink-soft">{t('catalog.svc.surcharge')}</span>
                <AmountInput value={l.pct} onChange={(pct) => patch(l.key, { pct })} suffix="%" label={`${t('catalog.svc.surcharge')} ${LICENSE_LABEL[l.key]}`} className="w-28" />
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

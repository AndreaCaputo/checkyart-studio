import { useState } from 'react'
import { useT } from '@/i18n'
import { LICENSE_LABEL, type LicenseKey, type ServiceLicense } from '@/db/types'
import { Select } from '@/ui/Field'
import { Tag } from '@/ui/misc'
import { AmountInput, StepIntro } from './optionParts'

const HINT: Record<LicenseKey, string> = {
  personal: 'catalog.svc.licPersonal',
  content: 'catalog.svc.licContent',
  merch: 'catalog.svc.licMerch',
}

const SWITCH =
  'relative shrink-0 cursor-pointer appearance-none rounded-full bg-soft-purple/50 transition-colors before:absolute before:left-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-surface before:shadow-sm before:transition-transform checked:bg-deep-purple checked:before:translate-x-5 disabled:cursor-default disabled:opacity-50 h-6 w-11'

const costOf = (l: ServiceLicense) => l.fee ?? l.pct
export const licenseInvalid = (l: ServiceLicense) => l.enabled && !(Number.isFinite(costOf(l)) && costOf(l) >= 0)

/** Usage rights offered by this service; each may have an extra cost, in % or fixed. */
export function LicensesStep({ list, onChange }: { list: ServiceLicense[]; onChange: (l: ServiceLicense[]) => void }) {
  const { t } = useT()
  // Cost switched on but not typed yet, or typed as 0: keep the box visible.
  const [costOn, setCostOn] = useState<LicenseKey[]>([])
  const patch = (key: LicenseKey, p: Partial<ServiceLicense>) => onChange(list.map((l) => (l.key === key ? { ...l, ...p } : l)))
  return (
    <div className="grid gap-4">
      <StepIntro title="Licenses / Usage rights">{t('catalog.svc.licensesIntro')}</StepIntro>
      <ul className="grid gap-2">
        {list.map((l) => {
          const fixed = l.fee !== undefined
          const hasCost = costOf(l) !== 0 || costOn.includes(l.key)
          return (
            <li key={l.key} className={`grid gap-3 rounded-2xl border p-3 sm:p-4 ${l.enabled ? 'border-soft-purple bg-lavender-light/40' : 'border-line'}`}>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  role="switch"
                  className={SWITCH}
                  checked={l.enabled}
                  disabled={l.key === 'personal'}
                  onChange={(e) => patch(l.key, { enabled: e.target.checked })}
                />
                <span>
                  <span className="flex flex-wrap items-center gap-2 font-semibold">
                    {LICENSE_LABEL[l.key]}
                    {l.key === 'personal' && <Tag>{t('catalog.svc.default')}</Tag>}
                    {l.enabled && costOf(l) === 0 && <Tag tone="mint">{t('catalog.svc.includedInPrice')}</Tag>}
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-soft">{t(HINT[l.key] as 'catalog.svc.licMerch')}</span>
                </span>
              </label>
              {l.key !== 'personal' && l.enabled && (
                <div className="flex min-h-11 flex-wrap items-center gap-2 pl-14 text-sm">
                  <label className="flex cursor-pointer items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      role="switch"
                      className={SWITCH}
                      aria-label={`${t('catalog.svc.extraCost')} ${LICENSE_LABEL[l.key]}`}
                      checked={hasCost}
                      onChange={(e) => {
                        setCostOn((cur) => (e.target.checked ? [...cur, l.key] : cur.filter((k) => k !== l.key)))
                        if (!e.target.checked) patch(l.key, { pct: 0, fee: undefined })
                      }}
                    />
                    {t('catalog.svc.extraCost')}
                  </label>
                  {hasCost && (
                    <>
                      <AmountInput
                        key={fixed ? 'eur' : 'pct'}
                        value={costOf(l)}
                        onChange={(n) => patch(l.key, fixed ? { fee: n } : { pct: n })}
                        suffix={fixed ? '€' : '%'}
                        label={`${t('catalog.svc.surcharge')} ${LICENSE_LABEL[l.key]}`}
                        className="w-28"
                      />
                      <Select
                        className="!w-auto"
                        aria-label={`${t('catalog.svc.priceType')} ${LICENSE_LABEL[l.key]}`}
                        value={fixed ? 'fee' : 'pct'}
                        onChange={(e) => {
                          setCostOn((cur) => [...cur, l.key])
                          patch(l.key, e.target.value === 'fee' ? { fee: l.pct, pct: 0 } : { pct: l.fee ?? 0, fee: undefined })
                        }}
                      >
                        <option value="pct">{t('catalog.svc.pctOfTotal')}</option>
                        <option value="fee">{t('catalog.svc.fixed')}</option>
                      </Select>
                    </>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

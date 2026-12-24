import { useT } from '@/i18n'
import { LICENSE_LABEL, RUSH_LABEL, type RushLevel } from '@/db/types'
import { formatEUR, type PriceBreakdown } from '@/lib/pricing'
import { serviceLabel } from '@/lib/serviceName'

/**
 * Breakdown rows shared by Terms, Recap and Detail: dt/dd pairs for a two-column grid.
 * Zero rows are hidden; the total is drawn by each screen.
 */
export function PriceRows({ price, rush, count }: { price: PriceBreakdown; rush: RushLevel; count: number }) {
  const { t, tp } = useT()
  const several = price.services.length > 1
  const rows: [key: string, label: string, value: number][] = [
    ['base', t('commissions.price.base', { assets: tp('commissions.assetCount', count) }), price.base],
    ['discount', t('commissions.price.discount'), -price.discount],
    ['addons', t('commissions.price.addons'), price.addons],
    ['packages', t('commissions.price.packages'), price.packages],
    ...price.services.map((s): [string, string, number] => {
      const label = `+ ${LICENSE_LABEL[s.licenseKey]}${s.licenseFee === undefined ? ` (${s.licensePct}%)` : ''}`
      return [`license:${s.serviceId}`, several ? `${label} · ${serviceLabel(s.serviceName)}` : label, s.license]
    }),
    ['privacy', t('commissions.privacyFeeNda'), price.privacy],
    ['rush', t('commissions.price.rush', { level: RUSH_LABEL[rush], pct: price.rushPct }), price.rush],
  ]
  return (
    <>
      {rows
        .filter(([key, , value]) => key === 'base' || value !== 0)
        .map(([key, label, value]) => (
          <div key={key} className="contents">
            <dt className="min-w-0">{label}</dt>
            <dd className="tabular-nums text-right">{formatEUR(value)}</dd>
          </div>
        ))}
    </>
  )
}

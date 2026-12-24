/** Read-only views of the client's choices, shared by Recap and Detail. */
import { useT } from '@/i18n'
import { LICENSE_LABEL, type ChosenAddon, type ChosenCustomization, type OrderItem, type ServiceSelection } from '@/db/types'
import { formatEUR } from '@/lib/pricing'
import { addonText, licenseExtra } from '@/lib/serviceOptions'
import { serviceLabel } from '@/lib/serviceName'
import { Swatch } from '@/ui/misc'

export function ColorChips({ colors }: { colors: string[] }) {
  return (
    <>
      {colors.map((hex, i) => (
        <span key={i} className="inline-flex items-center gap-1 align-middle mr-1.5">
          <Swatch hex={hex} size="size-4" />
          <span className="font-mono text-[11px]">{hex}</span>
        </span>
      ))}
    </>
  )
}

/** Add-ons and customizations of one asset; nothing when there are none. */
export function ItemChoices({ addons = [], customizations = [] }: { addons?: ChosenAddon[]; customizations?: ChosenCustomization[] }) {
  if (!addons.length && !customizations.length) return null
  return (
    <span className="block text-xs text-ink-soft break-words">
      {addons.map((a) => (
        <span key={a.optionId} className="block">+ {addonText(a)}</span>
      ))}
      {customizations.map((c) => (
        <span key={c.customizableId} className="block">
          {c.name}
          {(c.value.trim() || c.colors.length > 0) && ':'} {c.value.trim()} <ColorChips colors={c.colors} />
        </span>
      ))}
    </span>
  )
}

/** License, whole-service add-ons and packages, once per service in the cart. */
export function SelectionSummary({ items, selections }: { items: OrderItem[]; selections: ServiceSelection[] }) {
  const { t } = useT()
  return (
    <ul className="grid gap-3 text-sm">
      {selections.map((sel) => {
        const line = items.find((i) => i.serviceId === sel.serviceId)
        if (!line) return null
        return (
          <li key={sel.serviceId ?? '-'}>
            <p className="font-semibold">{serviceLabel(line.serviceName)}</p>
            <p>
              {LICENSE_LABEL[sel.license.key]}
              {licenseExtra(sel.license, formatEUR) && <span className="text-ink-soft"> · {licenseExtra(sel.license, formatEUR)}</span>}
            </p>
            {sel.addons.map((a) => (
              <p key={a.optionId} className="flex justify-between gap-2 text-ink-soft">
                <span className="min-w-0">+ {addonText(a)}</span>
                <span className="tabular-nums">{formatEUR(a.price * a.qty)}</span>
              </p>
            ))}
            {sel.packages.map((p) => (
              <p key={p.packageId} className="flex justify-between gap-2 text-ink-soft">
                <span className="min-w-0">{p.name}</span>
                <span className="tabular-nums">{p.price ? formatEUR(p.price) : t('commissions.choices.free')}</span>
              </p>
            ))}
          </li>
        )
      })}
    </ul>
  )
}

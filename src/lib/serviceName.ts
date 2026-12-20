import { t } from '@/i18n'

/**
 * Display name of a cart line's service snapshot. Lines without a service store fixed
 * text ('Senza servizio', 'Custom Badges', 'Custom Emotes': data, never translated);
 * show those in the UI language. Real service names are the artist's data and pass through.
 */
export function serviceLabel(name: string | undefined): string {
  switch (name) {
    case undefined:
    case '':
    case 'Senza servizio': // i18n-ignore (stored sentinel)
      return t('commissions.cart.noService')
    case 'Custom Badges':
      return t('commissions.cart.customBadges')
    case 'Custom Emotes':
      return t('commissions.cart.customEmotes')
    default:
      return name
  }
}

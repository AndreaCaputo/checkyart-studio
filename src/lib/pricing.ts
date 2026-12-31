import { locale } from '@/i18n'

export * from './priceOrder'

export const formatEUR = (n: number | undefined, loc: string = locale()) =>
  n === undefined ? '—' : new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR' }).format(n)

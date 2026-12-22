import { describe, expect, it } from 'vitest'
import { deadlineFromDelivery, longestDelivery, nextDiscount } from './logic'

describe('deadline from delivery time', () => {
  it.each([
    ['2026-03-10', '1w', '2026-03-17'],
    ['2026-12-22', '2w', '2027-01-05'],
    ['2026-01-31', '1m', '2026-02-28'],
    ['2028-01-31', '1m', '2028-02-29'],
    ['2026-11-30', '3m', '2027-02-28'],
    ['2026-07-15', '6m', '2027-01-15'],
  ] as const)('%s + %s = %s', (today, time, date) => {
    expect(deadlineFromDelivery(today, time)).toBe(date)
  })

  it('takes the longest time in the cart', () => {
    expect(longestDelivery([{ deliveryTime: '2w' }, {}, { deliveryTime: '2m' }, { deliveryTime: '1m' }])).toBe('2m')
    expect(longestDelivery([{}])).toBeUndefined()
    expect(longestDelivery([])).toBeUndefined()
  })
})

describe('next quantity discount', () => {
  const tier = (minQty: number) => ({ id: String(minQty), minQty, type: 'pct' as const, value: 10 })
  it('is the closest tier not reached yet', () => {
    expect(nextDiscount([tier(8), tier(4)], 3)?.minQty).toBe(4)
    expect(nextDiscount([tier(8), tier(4)], 4)?.minQty).toBe(8)
    expect(nextDiscount([tier(4)], 4)).toBeUndefined()
  })
})

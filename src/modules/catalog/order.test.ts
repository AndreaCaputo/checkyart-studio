import { describe, expect, it } from 'vitest'
import { arrayMove, dropIndex, reorderSubset, shiftFor, toggleId } from './order'

describe('arrayMove', () => {
  it('moves down and up', () => {
    expect(arrayMove(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(arrayMove(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
  })
  it('ignores out of range', () => expect(arrayMove(['a', 'b'], 0, 5)).toEqual(['a', 'b']))
})

describe('reorderSubset', () => {
  it('keeps hidden ids in place', () => {
    expect(reorderSubset(['a', 'X', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'X', 'a', 'b'])
  })
  it('full list when all visible', () => expect(reorderSubset(['a', 'b'], ['b', 'a'])).toEqual(['b', 'a']))
  it('produces a permutation (no duplicate sortOrders)', () => {
    const out = reorderSubset(['a', 'X', 'b', 'Y', 'c'], ['b', 'c', 'a'])
    expect([...out].sort()).toEqual(['X', 'Y', 'a', 'b', 'c'])
    expect(out).toEqual(['b', 'X', 'c', 'Y', 'a'])
  })
})

describe('dropIndex / shiftFor', () => {
  const centers = [40, 120, 200, 280] // rows 80px tall
  it('stays when barely moved', () => expect(dropIndex(centers, 1, 130)).toBe(1))
  it('moves past next centre', () => expect(dropIndex(centers, 1, 210)).toBe(2))
  it('moves to top', () => expect(dropIndex(centers, 3, 10)).toBe(0))
  it('moves to bottom', () => expect(dropIndex(centers, 0, 500)).toBe(3))
  it('shifts rows between from and to', () => {
    expect(shiftFor(2, 1, 3, 80)).toBe(-80)
    expect(shiftFor(3, 1, 3, 80)).toBe(-80)
    expect(shiftFor(0, 1, 3, 80)).toBe(0)
    expect(shiftFor(1, 3, 1, 80)).toBe(80)
    expect(shiftFor(3, 3, 1, 80)).toBe(0)
  })
})

describe('toggleId', () => {
  it('toggles', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b'])
  })
})

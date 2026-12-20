import { describe, expect, it } from 'vitest'
import { sortRows, type SortableRow } from './listSort'

const row = (code: string, extra: Partial<SortableRow> = {}): SortableRow => ({
  code,
  clientName: 'x',
  total: 0,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...extra,
})

describe('sortRows', () => {
  it('puts no-deadline last in both directions', () => {
    const rows = [row('A'), row('B', { deadline: '2026-03-01' }), row('C', { deadline: '2026-02-01' })]
    expect(sortRows(rows, 'deadline', 'asc').map((r) => r.code)).toEqual(['C', 'B', 'A'])
    expect(sortRows(rows, 'deadline', 'desc').map((r) => r.code)).toEqual(['B', 'C', 'A'])
  })
  it('sorts total numerically', () => {
    const rows = [row('A', { total: 10 }), row('B', { total: 100 }), row('C', { total: 5 })]
    expect(sortRows(rows, 'total', 'desc').map((r) => r.code)).toEqual(['B', 'A', 'C'])
  })
  it('sorts codes naturally', () => {
    const rows = [row('CK-10'), row('CK-2')]
    expect(sortRows(rows, 'code', 'asc').map((r) => r.code)).toEqual(['CK-2', 'CK-10'])
  })
})

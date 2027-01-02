import { useMemo, useState } from 'react'
import { useSortable } from '@/modules/catalog/useSortable'

let next = 0
const newKey = () => `row-${next++}`

/** A list of records without ids: a key for each row keeps focus and dragging on the right one. */
export function useRows<T extends object>(rows: T[], onChange: (rows: T[]) => void) {
  const [stored, setKeys] = useState<string[]>([])
  const fresh = useMemo(() => rows.map(newKey), [rows.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const keys = stored.length === rows.length ? stored : fresh
  const change = (nextRows: T[], nextKeys: string[]) => {
    setKeys(nextKeys)
    onChange(nextRows)
  }
  return {
    keys,
    edit: (i: number, patch: Partial<T>) => change(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)), keys),
    add: (row: T) => change([...rows, row], [...keys, newKey()]),
    remove: (i: number) => change(rows.filter((_, j) => j !== i), keys.filter((_, j) => j !== i)),
    sortable: useSortable(keys, (order) => change(order.map((k) => rows[keys.indexOf(k)]), order)),
  }
}

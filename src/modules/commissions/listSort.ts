export type SortKey = 'updated' | 'status' | 'client' | 'total' | 'deadline' | 'created'
export type SortDir = 'asc' | 'desc'

export interface SortableRow {
  /** Position of the status in the workflow, from draft to archived. */
  statusRank: number
  clientName: string
  total: number
  deadline?: string
  createdAt: string
  updatedAt: string
}

/** Default direction when a column is first clicked. */
export const DEFAULT_DIR: Record<SortKey, SortDir> = {
  updated: 'desc',
  status: 'asc',
  client: 'asc',
  total: 'desc',
  deadline: 'asc',
  created: 'desc',
}

/** Stable sort; rows with no deadline always go last, whatever the direction. */
export function sortRows<T extends SortableRow>(rows: T[], key: SortKey, dir: SortDir): T[] {
  const sign = dir === 'asc' ? 1 : -1
  const cmpStr = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  return rows
    .map((r, i) => ({ r, i }))
    .sort((x, y) => {
      const a = x.r
      const b = y.r
      let c = 0
      switch (key) {
        case 'status': c = a.statusRank - b.statusRank; break
        case 'client': c = cmpStr(a.clientName, b.clientName); break
        case 'total': c = a.total - b.total; break
        case 'created': c = a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0; break
        case 'updated': c = a.updatedAt < b.updatedAt ? -1 : a.updatedAt > b.updatedAt ? 1 : 0; break
        case 'deadline': {
          if (!a.deadline && !b.deadline) return x.i - y.i
          if (!a.deadline) return 1
          if (!b.deadline) return -1
          c = a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0
          break
        }
      }
      return c * sign || x.i - y.i
    })
    .map((x) => x.r)
}

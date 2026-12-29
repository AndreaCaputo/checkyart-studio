import { useState } from 'react'
import { useT } from '@/i18n'
import { portfolioRepo } from '@/db/repos'
import { PortfolioImageError, preparePortfolioImage } from '@/lib/portfolioImage'
import { useToast } from '@/ui/Toast'

export interface ImportSource {
  name: string
  title: string
  tags?: string[]
  blob: () => Promise<Blob | undefined>
}

/** Text for a failed image, naming the file. */
export function useImageErrorText() {
  const { t } = useT()
  return (e: unknown, name: string) => {
    if (e instanceof PortfolioImageError) return t(e.problem === 'tooBig' ? 'portfolio.error.tooBig' : 'portfolio.error.unreadable', { name })
    if (isFull(e)) return t('portfolio.error.full')
    return t('portfolio.error.save', { name })
  }
}
const isFull = (e: unknown) => {
  // Dexie wraps the cause in `inner`, and in `failures` for bulk writes.
  type Err = { name?: string; inner?: Err; failures?: Err[] | Record<number, Err> }
  const x = e as Err | undefined
  return [x, x?.inner, ...Object.values(x?.failures ?? {})].some((y) => y?.name === 'QuotaExceededError' || y?.inner?.name === 'QuotaExceededError')
}

/** Adds works one image at a time (large drawings decoded together can crash Safari). */
export function usePortfolioImport() {
  const { t, tp } = useT()
  const toast = useToast()
  const errorText = useImageErrorText()
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  async function run(sources: ImportSource[]) {
    if (!sources.length || progress) return
    setProgress({ done: 0, total: sources.length })
    let added = 0
    try {
      const first = await portfolioRepo.frontPosition(sources.length)
      for (const [i, s] of sources.entries()) {
        try {
          const blob = await s.blob()
          if (!blob) throw new PortfolioImageError('unreadable')
          const images = await preparePortfolioImage(blob, s.name)
          await portfolioRepo.create({ title: s.title, tags: s.tags, sortOrder: first + i }, images)
          added++
        } catch (e) {
          toast(errorText(e, s.name), 'error')
          if (isFull(e)) break
        }
        setProgress({ done: i + 1, total: sources.length })
      }
    } catch (e) {
      toast(t('common.error', { message: (e as Error).message }), 'error')
    } finally {
      setProgress(null)
      if (added) toast(tp('portfolio.added', added))
    }
  }
  return { run, progress }
}

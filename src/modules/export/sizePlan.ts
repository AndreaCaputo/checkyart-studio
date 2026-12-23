/**
 * Pure planning of high-quality downscales.
 * Canvas bilinear smoothing loses detail when shrinking by more than 2× in one draw,
 * so we halve progressively while the current size is > 2× the target, then do one
 * final step to the exact target.
 */

import { t } from '@/i18n'

export interface StepPlan {
  /** Intermediate sizes (longest side, px) ending with the target. */
  steps: number[]
  /** True when the source is smaller than the target (quality loss: warn). */
  upscale: boolean
}

export function planSteps(src: number, target: number): StepPlan {
  if (!(src > 0) || !(target > 0)) throw new Error(t('export.err.invalidSizes'))
  if (src <= target) return { steps: src === target ? [] : [target], upscale: src < target }
  const steps: number[] = []
  let cur = src
  while (cur > target * 2) {
    cur = Math.round(cur / 2)
    steps.push(cur)
  }
  steps.push(target)
  return { steps, upscale: false }
}

export interface SizeJob {
  target: number
  /** Size of the source to draw from: `master` or a previously generated size. */
  from: number | 'master'
  steps: number[]
  upscale: boolean
}

/**
 * Plan every size of one spec. Sizes are processed from largest to smallest and each
 * one is derived from the previous output when that is >= target (so 112→56→28 are
 * exact single halvings), otherwise from the master.
 */
export function planSizeChain(masterSize: number, targets: number[]): SizeJob[] {
  const sorted = [...new Set(targets)].filter((t) => t > 0).sort((a, b) => b - a)
  const jobs: SizeJob[] = []
  let prev: number | undefined
  for (const target of sorted) {
    const useMaster = prev === undefined || prev < target || masterSize < prev
    const srcSize = useMaster ? masterSize : (prev as number)
    const plan = planSteps(srcSize, target)
    jobs.push({ target, from: useMaster ? 'master' : srcSize, steps: plan.steps, upscale: plan.upscale })
    prev = target
  }
  return jobs
}

/** Fixed width, proportional height (no padding, no square). */
export function sizeForWidth(w: number, h: number, width: number): { width: number; height: number; upscaled: boolean } {
  return { width, height: Math.max(1, Math.round((h * width) / w)), upscaled: w < width }
}

/** Fit (contain) a w×h source into a box, keeping proportions. */
export function fitContain(w: number, h: number, boxW: number, boxH: number) {
  const scale = Math.min(boxW / w, boxH / h)
  const dw = Math.max(1, Math.round(w * scale))
  const dh = Math.max(1, Math.round(h * scale))
  return { dw, dh, dx: Math.round((boxW - dw) / 2), dy: Math.round((boxH - dh) / 2) }
}

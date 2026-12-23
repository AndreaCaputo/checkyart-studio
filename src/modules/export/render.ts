/** Canvas side of the export: progressive high-quality downscale + ZIP building. */
import JSZip from 'jszip'
import { t } from '@/i18n'
import type { PackageFile, UUID } from '@/db/types'
import { getFile } from '@/db/files'
import { bitmapSize, canvasToBlob, createCanvas, loadBitmap, nextFrame } from '@/lib/image'
import { addPackagesToZip } from '@/lib/packageZip'
import { exceedsLimit, type PlannedFile } from './exportPlan'
import { fitContain, planSizeChain, planSteps, sizeForWidth } from './sizePlan'

type Source = CanvasImageSource & { width: number; height: number }

export interface GeneratedFile extends PlannedFile {
  blob: Blob
  bytes: number
  tooBig: boolean
  upscaled: boolean
}

function drawStep(src: CanvasImageSource, sw: number, sh: number, w: number, h: number): HTMLCanvasElement {
  const c = createCanvas(w, h) // fresh canvas = fully transparent
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error(t('export.err.canvas2d'))
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, sw, sh, 0, 0, w, h)
  return c
}

/** Downscale following `steps` (longest side), then place centered in a W×H box (contain). */
function resizeSteps(src: Source, steps: number[], boxW: number, boxH: number): HTMLCanvasElement {
  let cur: Source = src
  let cw = src.width
  let ch = src.height
  const { dw, dh, dx, dy } = fitContain(cw, ch, boxW, boxH)
  const finalLong = Math.max(dw, dh)
  for (const s of steps.slice(0, -1)) {
    const k = s / Math.max(cw, ch)
    const nw = Math.max(1, Math.round(cw * k))
    const nh = Math.max(1, Math.round(ch * k))
    if (Math.max(nw, nh) <= finalLong) break
    cur = drawStep(cur, cw, ch, nw, nh)
    cw = nw
    ch = nh
  }
  const out = createCanvas(boxW, boxH)
  const ctx = out.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(cur, 0, 0, cw, ch, dx, dy, dw, dh)
  return out
}

async function loadMaster(fileId: UUID): Promise<{ blob: Blob; source: Source }> {
  const f = await getFile(fileId)
  if (!f) throw new Error(t('export.err.masterMissing'))
  const bmp = await loadBitmap(f.blob)
  const { width, height } = bitmapSize(bmp)
  if ('naturalWidth' in bmp) {
    // Normalise HTMLImageElement into a canvas so width/height are reliable.
    const c = createCanvas(width, height)
    c.getContext('2d')!.drawImage(bmp, 0, 0)
    return { blob: f.blob, source: c }
  }
  return { blob: f.blob, source: bmp }
}

/** Original bytes of the master, or a proportional resize when a width is asked (Twitch panel). */
async function generateNative(p: PlannedFile): Promise<GeneratedFile> {
  const asIs = (blob: Blob, width: number, height: number): GeneratedFile => ({
    ...p,
    size: { label: `${width}×${height}`, width, height },
    blob,
    bytes: blob.size,
    tooBig: false,
    upscaled: false,
  })
  if (!p.size.width) {
    const f = await getFile(p.item.fileId)
    if (f?.width && f.height) return asIs(f.blob, f.width, f.height)
  }
  const { blob: master, source } = await loadMaster(p.item.fileId)
  try {
    if (!p.size.width || p.size.width === source.width) return asIs(master, source.width, source.height)
    const { width, height, upscaled } = sizeForWidth(source.width, source.height, p.size.width)
    let cur: Source = source
    for (const w of planSteps(source.width, width).steps) {
      const h = w === width ? height : Math.max(1, Math.round((source.height * w) / source.width))
      cur = drawStep(cur, cur.width, cur.height, w, h)
    }
    return { ...asIs(await canvasToBlob(cur as HTMLCanvasElement), width, height), upscaled }
  } finally {
    if ('close' in source && typeof source.close === 'function') source.close()
  }
}

/**
 * Generate every planned file. Files of the same item+platform are derived from each
 * other (112 → 56 → 28). Yields to the event loop between files.
 */
export async function generateFiles(
  plan: PlannedFile[],
  onProgress: (done: number, total: number, current: PlannedFile) => void,
  signal?: { cancelled: boolean },
): Promise<GeneratedFile[]> {
  const results: GeneratedFile[] = []
  const byItem = new Map<UUID, PlannedFile[]>()
  for (const p of plan) byItem.set(p.item.fileId, [...(byItem.get(p.item.fileId) ?? []), p])
  let done = 0

  for (const [fileId, files] of byItem) {
    if (signal?.cancelled) break
    if (files[0].kind === 'native') {
      for (const p of files) {
        results.push(await generateNative(p))
        onProgress(++done, plan.length, p)
      }
      await nextFrame()
      continue
    }
    const { blob: masterBlob, source } = await loadMaster(fileId)
    const masterLong = Math.max(source.width, source.height)
    try {
      // previews: original master bytes
      for (const p of files.filter((f) => f.kind === 'preview')) {
        results.push({ ...p, blob: masterBlob, bytes: masterBlob.size, tooBig: false, upscaled: false })
        onProgress(++done, plan.length, p)
      }
      const groups = new Map<string, PlannedFile[]>()
      for (const p of files.filter((f) => f.kind === 'asset')) {
        const k = `${p.platform}:${p.assetType}`
        groups.set(k, [...(groups.get(k) ?? []), p])
      }
      for (const group of groups.values()) {
        const jobs = planSizeChain(
          masterLong,
          group.map((g) => Math.max(g.size.width, g.size.height)),
        )
        const made = new Map<number, HTMLCanvasElement>()
        for (const job of jobs) {
          if (signal?.cancelled) break
          const src: Source = job.from === 'master' ? source : (made.get(job.from) ?? source)
          for (const p of group.filter((g) => Math.max(g.size.width, g.size.height) === job.target)) {
            const canvas = resizeSteps(src, job.steps, p.size.width, p.size.height)
            made.set(job.target, canvas)
            const blob = await canvasToBlob(canvas)
            results.push({ ...p, blob, bytes: blob.size, tooBig: exceedsLimit(blob.size, p.maxFileKB), upscaled: job.upscale })
            onProgress(++done, plan.length, p)
            await nextFrame()
          }
        }
      }
    } finally {
      if ('close' in source && typeof source.close === 'function') source.close()
    }
    await nextFrame()
  }
  return results
}

export interface ZipExtras {
  packages: { name: string; files: PackageFile[] }[]
  /** Folder inside the ZIP, with trailing slash. */
  root: string
}

/** `missing` = names of package files no longer in storage (the ZIP is built without them). */
export async function buildZip(
  files: Pick<GeneratedFile, 'zipPath' | 'blob'>[],
  extras?: ZipExtras,
  onProgress?: (percent: number) => void,
): Promise<{ blob: Blob; missing: string[] }> {
  const zip = new JSZip()
  for (const f of files) zip.file(f.zipPath, f.blob, { binary: true })
  const missing = extras ? await addPackagesToZip(zip, extras.packages, extras.root) : []
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' }, (m) =>
    onProgress?.(m.percent),
  )
  return { blob, missing }
}

import { getLang, t, type Lang } from '@/i18n'
/**
 * Slicer engine: Web Worker + OffscreenCanvas when available, main-thread fallback
 * otherwise (yielding between cells so the UI keeps painting progress).
 */
import { domFactory, processCell, sampleRects, transparencyOf, type CellJob, type CellResult, type ImageSource, type SampleResult, type SliceOptions } from '@/modules/slicer/pipeline'
import type { Rect } from '@/modules/slicer/core'
import type { SlicerRequest, SlicerResponse } from './slicerProtocol'

export interface SlicerEngine {
  readonly kind: 'worker' | 'main'
  load(blob: Blob): Promise<{ width: number; height: number }>
  sample(rects: Rect[]): Promise<SampleResult[]>
  transparency(rects: Rect[]): Promise<number[]>
  process(jobs: CellJob[], options: SliceOptions, onCell: (r: CellResult, done: number, total: number) => void): Promise<void>
  dispose(): void
}

/* ---------------- worker ---------------- */

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

type Pending = { resolve: (m: SlicerResponse) => void; reject: (e: Error) => void; onCell?: (m: Extract<SlicerResponse, { type: 'cell' }>) => void }

class WorkerEngine implements SlicerEngine {
  readonly kind = 'worker' as const
  private seq = 0
  private pending = new Map<number, Pending>()
  constructor(private worker: Worker) {
    worker.onmessage = (e: MessageEvent<SlicerResponse>) => {
      const m = e.data
      const p = this.pending.get(m.reqId)
      if (!p) return
      if (m.type === 'cell') return p.onCell?.(m)
      this.pending.delete(m.reqId)
      if (m.type === 'error') p.reject(new Error(m.message === 'no-image-loaded' ? t('data.worker.noImage') : m.message))
      else p.resolve(m)
    }
    worker.onerror = (e) => {
      const err = new Error(e.message || t('data.worker.generic'))
      for (const p of this.pending.values()) p.reject(err)
      this.pending.clear()
    }
  }
  private send(req: DistributiveOmit<SlicerRequest, 'reqId'>, onCell?: Pending['onCell']): Promise<SlicerResponse> {
    const reqId = ++this.seq
    return new Promise((resolve, reject) => {
      this.pending.set(reqId, { resolve, reject, onCell })
      this.worker.postMessage({ ...req, reqId, lang: getLang() } as SlicerRequest & { lang: Lang })
    })
  }
  async load(blob: Blob) {
    const m = await this.send({ type: 'load', blob })
    if (m.type !== 'loaded') throw new Error(t('data.worker.unexpected'))
    return { width: m.width, height: m.height }
  }
  async sample(rects: Rect[]) {
    const m = await this.send({ type: 'sample', rects })
    return m.type === 'samples' ? m.samples : []
  }
  async transparency(rects: Rect[]) {
    const m = await this.send({ type: 'transparency', rects })
    return m.type === 'transparency' ? m.values : []
  }
  async process(jobs: CellJob[], options: SliceOptions, onCell: (r: CellResult, done: number, total: number) => void) {
    await this.send({ type: 'process', jobs, options }, (m) => onCell(m.result, m.done, m.total))
  }
  dispose() {
    this.worker.terminate()
    this.pending.clear()
  }
}

/* ---------------- main thread ---------------- */

const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 0))

class MainEngine implements SlicerEngine {
  readonly kind = 'main' as const
  private src: ImageSource | null = null
  private size = { width: 0, height: 0 }
  async load(blob: Blob) {
    if (this.src && 'close' in this.src) this.src.close()
    let src: ImageSource
    if (typeof createImageBitmap === 'function') {
      src = await createImageBitmap(blob, { premultiplyAlpha: 'none' }).catch(() => createImageBitmap(blob))
      this.size = { width: src.width, height: src.height }
    } else {
      const url = URL.createObjectURL(blob)
      try {
        const img = new Image()
        img.src = url
        await img.decode()
        src = img
        this.size = { width: img.naturalWidth, height: img.naturalHeight }
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    this.src = src
    return this.size
  }
  private need(): ImageSource {
    if (!this.src) throw new Error(t('data.worker.noImage'))
    return this.src
  }
  async sample(rects: Rect[]) {
    return sampleRects(this.need(), this.size.width, this.size.height, rects, domFactory)
  }
  async transparency(rects: Rect[]) {
    return transparencyOf(this.need(), this.size.width, this.size.height, rects, domFactory)
  }
  async process(jobs: CellJob[], options: SliceOptions, onCell: (r: CellResult, done: number, total: number) => void) {
    const src = this.need()
    let done = 0
    for (const job of jobs) {
      await yieldFrame()
      const r = await processCell(src, this.size.width, this.size.height, job, options, domFactory)
      onCell(r, ++done, jobs.length)
    }
  }
  dispose() {
    if (this.src && 'close' in this.src) this.src.close()
    this.src = null
  }
}

function workerSupported(): boolean {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') return false
  try {
    return !!new OffscreenCanvas(1, 1).getContext('2d')
  } catch {
    return false
  }
}

/**
 * Create an engine and load the image. If the worker fails to start or to decode,
 * falls back to the main thread transparently.
 */
export async function createSlicerEngine(blob: Blob): Promise<{ engine: SlicerEngine; width: number; height: number }> {
  if (workerSupported()) {
    let engine: WorkerEngine | null = null
    try {
      const w = new Worker(new URL('./slicer.worker.ts', import.meta.url), { type: 'module' })
      engine = new WorkerEngine(w)
      const size = await Promise.race([
        engine.load(blob),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error(t('data.worker.timeout'))), 20000)),
      ])
      return { engine, ...size }
    } catch {
      engine?.dispose()
    }
  }
  const engine = new MainEngine()
  const size = await engine.load(blob)
  return { engine, ...size }
}

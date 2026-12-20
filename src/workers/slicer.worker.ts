/// <reference lib="webworker" />
/**
 * Auto-Slicer worker: decodes the uploaded board once (ImageBitmap) and slices cells
 * with OffscreenCanvas off the main thread, posting progress per cell.
 */
import { offscreenFactory, processCell, sampleRects, transparencyOf } from '@/modules/slicer/pipeline'
import type { SlicerRequest, SlicerResponse } from './slicerProtocol'
import { isLang, setLang } from '@/i18n'

const ctx = self as unknown as DedicatedWorkerGlobalScope
let bitmap: ImageBitmap | null = null

const post = (m: SlicerResponse) => ctx.postMessage(m)

ctx.onmessage = async (e: MessageEvent<SlicerRequest>) => {
  const msg = e.data
  // The worker has no UI: each request carries the language, so its errors match the UI.
  const lang = (msg as { lang?: unknown }).lang
  if (isLang(lang)) setLang(lang)
  try {
    if (msg.type === 'load') {
      bitmap?.close()
      bitmap = await createImageBitmap(msg.blob, { premultiplyAlpha: 'none' })
      post({ type: 'loaded', reqId: msg.reqId, width: bitmap.width, height: bitmap.height })
      return
    }
    if (!bitmap) throw new Error('no-image-loaded') // technical code, mapped to t() in slicerEngine
    const { width, height } = bitmap
    if (msg.type === 'sample') {
      post({ type: 'samples', reqId: msg.reqId, samples: sampleRects(bitmap, width, height, msg.rects, offscreenFactory) })
    } else if (msg.type === 'transparency') {
      post({ type: 'transparency', reqId: msg.reqId, values: transparencyOf(bitmap, width, height, msg.rects, offscreenFactory) })
    } else if (msg.type === 'process') {
      let done = 0
      for (const job of msg.jobs) {
        const result = await processCell(bitmap, width, height, job, msg.options, offscreenFactory)
        done++
        post({ type: 'cell', reqId: msg.reqId, result, done, total: msg.jobs.length })
      }
      post({ type: 'done', reqId: msg.reqId })
    }
  } catch (err) {
    post({ type: 'error', reqId: msg.reqId, message: err instanceof Error ? err.message : String(err) })
  }
}

/** Messages between the Auto-Slicer UI and `slicer.worker.ts`. */
import type { CellJob, CellResult, SampleResult, SliceOptions } from '@/modules/slicer/pipeline'
import type { Rect } from '@/modules/slicer/core'

export type SlicerRequest =
  | { type: 'load'; reqId: number; blob: Blob }
  | { type: 'sample'; reqId: number; rects: Rect[] }
  | { type: 'transparency'; reqId: number; rects: Rect[] }
  | { type: 'process'; reqId: number; jobs: CellJob[]; options: SliceOptions }

export type SlicerResponse =
  | { type: 'loaded'; reqId: number; width: number; height: number }
  | { type: 'samples'; reqId: number; samples: SampleResult[] }
  | { type: 'transparency'; reqId: number; values: number[] }
  | { type: 'cell'; reqId: number; result: CellResult; done: number; total: number }
  | { type: 'done'; reqId: number }
  | { type: 'error'; reqId: number; message: string }

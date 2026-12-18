/** Canvas/image helpers shared by Template Generator, Auto-Slicer, Export and Preview. */

/** iPadOS Safari caps canvas area (~16.7 MP historically). Stay under it. */
export const MAX_CANVAS_PIXELS = 16_000_000
export const MAX_CANVAS_SIDE = 8192

export function canvasFits(w: number, h: number): boolean {
  return w > 0 && h > 0 && w <= MAX_CANVAS_SIDE && h <= MAX_CANVAS_SIDE && w * h <= MAX_CANVAS_PIXELS
}

export function createCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Impossibile generare il PNG (canvas troppo grande?).'))), type, quality),
  )
}

/** Decode a Blob into an ImageBitmap (fallback to HTMLImageElement). */
export async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob)
    } catch {
      /* fall through */
    }
  }
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function bitmapSize(b: ImageBitmap | HTMLImageElement) {
  return 'naturalWidth' in b ? { width: b.naturalWidth, height: b.naturalHeight } : { width: b.width, height: b.height }
}

/** Yield to the event loop so long loops don't freeze the UI. */
export const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0))

import type { CSSProperties } from 'react'
import { Download, AlertTriangle } from 'lucide-react'
import { useT } from '@/i18n'
import { useBlobUrl } from '@/ui/useFileUrl'
import { formatBytes } from '@/lib/download'
import type { GeneratedFile } from './render'

/** Transparent checkerboard background (inline, so it does not depend on shared CSS). */
export const checkerStyle: CSSProperties = {
  backgroundColor: '#fff',
  backgroundImage:
    'linear-gradient(45deg, #ece9f7 25%, transparent 25%), linear-gradient(-45deg, #ece9f7 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ece9f7 75%), linear-gradient(-45deg, transparent 75%, #ece9f7 75%)',
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
}

/** One generated file: real pixel size + zoomed view, size info, single download. */
export function FileCard({ file, onDownload }: { file: GeneratedFile; onDownload: (f: GeneratedFile) => void }) {
  const { t } = useT()
  const url = useBlobUrl(file.blob)
  const w = file.size.width
  const h = file.size.height
  // Zoom so the preview box is ~112px; small sizes get crisp pixels.
  const zoom = Math.max(1, Math.min(4, Math.floor(112 / Math.max(w, h))))
  // Masters and native files are too large to be shown at their real size.
  const fitted = file.kind !== 'asset'
  return (
    <figure className={`rounded-2xl border bg-surface p-3 flex flex-col gap-2 ${file.tooBig ? 'border-rose' : 'border-line'}`}>
      <div className="flex items-end gap-2 rounded-xl p-2 min-h-32" style={checkerStyle}>
        {url && (
          fitted ? (
            <img src={url} alt={file.fileName} className="size-28 object-contain mx-auto" draggable={false} />
          ) : (
            <>
              <img src={url} alt="" width={w} height={h} style={{ width: w, height: h }} className="shrink-0" draggable={false} title={t('export.file.realSize')} />
              {zoom > 1 && (
                <img
                  src={url}
                  alt={file.fileName}
                  style={{ width: w * zoom, height: h * zoom, imageRendering: zoom >= 3 ? 'pixelated' : 'auto' }}
                  className="ml-auto min-w-0 object-contain object-right-bottom"
                  draggable={false}
                  title={t('export.file.zoomTitle', { n: zoom })}
                />
              )}
            </>
          )
        )}
      </div>
      <figcaption className="text-xs grid gap-1">
        <span className="font-semibold text-ink break-all leading-snug">{file.fileName}</span>
        <span className="flex items-center justify-between gap-2 text-ink-soft">
          <span className="tabular-nums">
            {w}×{h} · {formatBytes(file.bytes)}
            {zoom > 1 && !fitted && <span className="opacity-70">{t('export.file.zoomLabel', { n: zoom })}</span>}
          </span>
          <button
            type="button"
            onClick={() => onDownload(file)}
            className="grid place-items-center size-11 -m-2 rounded-full text-deep-purple hover:bg-lavender-light"
            aria-label={t('export.file.downloadAria', { name: file.fileName })}
            title={t('export.file.downloadTitle')}
          >
            <Download className="size-4" />
          </button>
        </span>
        {file.tooBig && (
          <span className="flex items-center gap-1 text-rose-ink font-semibold">
            <AlertTriangle className="size-3.5" /> {t('export.file.tooBig', { kb: file.maxFileKB ?? '' })}
          </span>
        )}
        {file.upscaled && <span className="text-peach-ink">{t('export.file.upscaled')}</span>}
      </figcaption>
    </figure>
  )
}

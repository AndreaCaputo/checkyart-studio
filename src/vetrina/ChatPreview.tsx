/** How the emotes look in a live chat: real size, among the messages, on light and dark. */
import { useState } from 'react'
import type { ShowcaseDesign } from '@/lib/showcase'
import { Block, Segments, type SiteImage } from './parts'
import type { SiteText } from './text'

const LINES = [
  { name: 'mochi_cat', tone: 'text-rose-ink', emotes: 1 },
  { name: 'NoaPlays', tone: 'text-mint-ink', emotes: 3 },
  { name: 'pixelfox', tone: 'text-deep-purple', emotes: 1 },
] as const

export function ChatPreview({ designs, Img, t }: { designs: ShowcaseDesign[]; Img: SiteImage; t: SiteText['t'] }) {
  const emotes = designs.filter((d) => d.chat)
  const [id, setId] = useState<string>()
  const [mode, setMode] = useState<'dark' | 'light'>('dark')
  const on = emotes.find((d) => d.id === id) ?? emotes[0]
  if (!on?.chat) return null
  const path = on.chat
  return (
    <Block title={t('site.chat')}>
      <div className="-mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">{t('site.chat.hint')}</p>
        <Segments current="pressed" value={mode} onChange={setMode} options={[{ value: 'dark', label: t('site.chat.dark') }, { value: 'light', label: t('site.chat.light') }]} />
      </div>
      {emotes.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('site.chat.pick')}>
          {emotes.map((d) => (
            <button key={d.id} type="button" aria-pressed={d === on} onClick={() => setId(d.id)} className={`flex min-h-11 max-w-full items-center gap-2 rounded-xl border-2 py-1 pl-1 pr-3 text-sm font-semibold transition-colors ${d === on ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'}`}>
              <Img path={d.image} alt="" className="size-9 shrink-0 rounded-lg bg-lavender-light object-contain" />
              <span className="truncate">{d.name}</span>
            </button>
          ))}
        </div>
      )}
      <div data-theme={mode === 'dark' ? 'notte' : 'lavanda'} className="grid grid-cols-1 items-center gap-4 rounded-2xl border border-line bg-canvas p-4 text-ink sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-8">
        <ul className="grid gap-2 text-sm">
          {LINES.map((l, i) => (
            <li key={l.name} className="leading-7">
              <span className={`font-bold ${l.tone}`}>{l.name}</span>: {t(`site.chat.line${i + 1}` as 'site.chat.line1')}{' '}
              {Array.from({ length: l.emotes }, (_, j) => <Img key={`${path}${j}`} path={path} alt={j ? '' : on.name} className="mr-1 inline-block size-7 object-contain align-middle" />)}
            </li>
          ))}
        </ul>
        <div className="flex items-end gap-5 text-center text-xs text-ink-soft">
          <span className="grid justify-items-center gap-1.5"><Img key={path} path={path} alt="" className="size-7 object-contain" />28 px</span>
          <span className="grid justify-items-center gap-1.5"><Img key={path} path={path} alt="" className="size-14 object-contain" />56 px</span>
        </div>
      </div>
    </Block>
  )
}

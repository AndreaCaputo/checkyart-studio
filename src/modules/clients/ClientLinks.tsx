import { AtSign, Camera, Globe, Link2, Music2, Play, Tv, type LucideIcon } from 'lucide-react'
import { clientLinkList, KIND_LABEL, type LinkKind } from './clientLogic'
import type { ClientLinks as Links } from '@/db/types'

const ICON: Record<LinkKind, LucideIcon> = {
  vgen: Link2, twitch: Tv, instagram: Camera, x: AtSign, twitter: AtSign, youtube: Play, tiktok: Music2,
  bluesky: AtSign, discord: AtSign, kofi: Globe, patreon: Globe, other: Globe,
}

/** Tidy list of clickable chips: icon + platform + handle. */
export function ClientLinkChips({ links, max }: { links: Links | undefined; max?: number }) {
  const list = clientLinkList(links)
  const shown = max ? list.slice(0, max) : list
  if (!list.length) return null
  return (
    <ul className="flex flex-wrap gap-2">
      {shown.map((l, i) => {
        const Icon = ICON[l.kind]
        return (
          <li key={l.url + i}>
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title={l.url}
              className="inline-flex items-center gap-1.5 rounded-full bg-lavender-light px-3 min-h-9 text-sm font-semibold text-deep-purple hover:bg-lavender transition-colors"
            >
              <Icon className="size-4 shrink-0" />
              <span className="text-ink-soft font-medium">{KIND_LABEL[l.kind]}</span>
              <span className="break-all">{l.label}</span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}

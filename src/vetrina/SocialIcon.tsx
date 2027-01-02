/** Small marks for the networks artists use most. Drawn here: the site loads nothing from outside. */
import { Globe } from 'lucide-react'
import type { ReactNode } from 'react'

const MARKS: [RegExp, ReactNode][] = [
  [/(^|\.)instagram\.com$/, <><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></>],
  [/(^|\.)twitch\.tv$/, <path d="M21 2H3v16h5v4l4-4h5l4-4V2zM11 11V7M16 11V7" />],
  [/(^|\.)tiktok\.com$/, <path d="M14 3v12.5a4 4 0 1 1-4-4M14 3c.3 3 2.5 5 5.5 5.2" />],
  [/(^|\.)(youtube\.com|youtu\.be)$/, <><rect x="2" y="5" width="20" height="14" rx="4" /><path d="m10 9 5 3-5 3z" /></>],
  [/(^|\.)(twitter|x)\.com$/, <path d="m4 4 16 16M20 4 4 20" />],
]

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function SocialIcon({ url, className = '' }: { url: string; className?: string }) {
  const host = hostOf(url)
  const mark = MARKS.find(([re]) => re.test(host))?.[1]
  if (!mark) return <Globe className={className} aria-hidden />
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {mark}
    </svg>
  )
}

import type { ArtistProfile, PortfolioWork, StudioStatus, UUID } from '@/db/types'

export interface PublicWork {
  id: UUID
  title: string
  description: string
  tags: string[]
  date?: string
  fileId: UUID
  thumbFileId: UUID
}
export interface PublicPortfolio {
  artist: { name: string; bio: string; status: StudioStatus; links: { label: string; url: string }[]; email?: string; timezone?: string }
  works: PublicWork[]
}

/**
 * The only data a client may see. Fields are copied one by one, never spread, so a field
 * added to the internal records stays private until someone lists it here on purpose.
 */
export function publicPortfolio(works: readonly PortfolioWork[], profile: ArtistProfile): PublicPortfolio {
  return {
    artist: {
      name: profile.name,
      bio: profile.bio,
      status: profile.studioStatus,
      links: profile.links.filter((l) => /^https?:\/\//i.test(l.url)).map((l) => ({ label: l.label, url: l.url })),
      // Only when set: an older site and this one must read the same data.
      ...(profile.email?.trim() && { email: profile.email.trim() }),
      ...(profile.showLocalTime && { timezone: profile.timezone }),
    },
    works: works
      .filter((w) => w.visible)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((w) => ({
        id: w.id,
        title: w.title,
        description: w.description,
        tags: [...w.tags],
        date: w.date,
        fileId: w.fileId,
        thumbFileId: w.thumbFileId,
      })),
  }
}

/** Tags in use, most used first. */
export function tagsOf(works: readonly { tags: string[] }[]): string[] {
  const n = new Map<string, number>()
  for (const w of works) for (const t of w.tags) n.set(t, (n.get(t) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
}

/** "Emote, chibi, emote" → ["Emote", "chibi"] (trimmed, no repeats whatever the case). */
export function parseTags(text: string): string[] {
  const seen = new Set<string>()
  return text
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t && !seen.has(t.toLowerCase()) && !!seen.add(t.toLowerCase()))
}

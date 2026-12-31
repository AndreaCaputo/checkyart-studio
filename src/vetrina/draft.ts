/** The request being written lives as long as the browser tab, so the mail app or a reload never wipes it. */
import type { UUID } from '@/db/types'
import { addPick, cleanDraft, emptyDraft, type RequestDraft } from '@/lib/request'
import type { ShowcaseService } from '@/lib/showcase'

const key = (id: UUID) => `checkyart.site.request.${id}`
export function readDraft(s: ShowcaseService): RequestDraft {
  try {
    return cleanDraft(s, JSON.parse(sessionStorage.getItem(key(s.id)) ?? 'null'))
  } catch {
    return emptyDraft(s)
  }
}
export function saveDraft(id: UUID, draft: RequestDraft) {
  try {
    sessionStorage.setItem(key(id), JSON.stringify(draft))
  } catch {
    /* private mode */
  }
}
/** Chosen on the service page: the request opens with it, beside what was already there. */
export function pickDesign(s: ShowcaseService, designId: UUID) {
  const d = readDraft(s)
  if (!d.picks.some((p) => p.designId === designId)) saveDraft(s.id, addPick(d, designId))
}

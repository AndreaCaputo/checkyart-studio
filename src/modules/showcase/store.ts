/** Choices, connection and publishing of the public site. */
import { useSyncExternalStore } from 'react'
import { blobToBase64 } from '@/db/backup'
import { db } from '@/db/db'
import { getArtistProfile, getPricingRules } from '@/db/settings'
import type { UUID } from '@/db/types'
import { publishToGithub, type GithubTarget } from '@/lib/githubPublish'
import { queueByService } from '@/lib/queue'
import { buildShowcase, CHAT_SIDE, contentKey, COPY_SIDE, isPlain, PLAIN_SIDE, STRENGTHS, type ShowcaseData, type ShowcaseImage, type Watermark } from '@/lib/showcase'
import { chatCopy, plainCopy, signedCopy } from '@/lib/watermark'

const CHOICES = 'showcase'
const PUBLISHED = 'showcasePublished'

export interface Choices {
  serviceIds: UUID[]
  watermark: Watermark
}
export interface Published {
  at: string
  key: string
  /** The page data as GitHub knows it: tells whether another device published after this one. */
  sha?: string
}

/** The text is never empty: nothing may be published without a signature. */
export async function getChoices(): Promise<Choices> {
  const v = (await db.settings.get(CHOICES))?.value as { serviceIds?: UUID[]; text?: string; strength?: Watermark['strength'] } | undefined
  const strength = STRENGTHS.find((x) => x === v?.strength) ?? 'medium'
  return { serviceIds: v?.serviceIds ?? [], watermark: { text: v?.text?.trim() || `© ${(await getArtistProfile()).name}`, strength } }
}
export async function saveChoices(patch: { text?: string; strength?: Watermark['strength'] }) {
  await db.transaction('rw', db.settings, async () => {
    const old = (await db.settings.get(CHOICES))?.value as object | undefined
    await db.settings.put({ key: CHOICES, value: { ...old, ...patch } })
  })
}
/** Add or remove one service, reading the list inside the write so quick taps never undo each other. */
export const toggleService = (id: UUID, on: boolean) =>
  db.transaction('rw', db.settings, async () => {
    const old = (await db.settings.get(CHOICES))?.value as { serviceIds?: UUID[] } | undefined
    const rest = (old?.serviceIds ?? []).filter((x) => x !== id)
    await db.settings.put({ key: CHOICES, value: { ...old, serviceIds: on ? [...rest, id] : rest } })
  })
export const getPublished = async () => (await db.settings.get(PUBLISHED))?.value as Published | undefined

export interface Built {
  data: ShowcaseData
  images: Map<string, ShowcaseImage>
  key: string
}
export async function buildFromDb(): Promise<Built> {
  const [profile, rules, choices, works, services, categories, items, orders] = await Promise.all([
    getArtistProfile(), getPricingRules(), getChoices(), db.portfolio.toArray(), db.services.toArray(), db.categories.toArray(), db.catalogItems.toArray(), db.orders.toArray(),
  ])
  const free = new Map([...queueByService(services, orders)].map(([id, q]) => [id, q.free]))
  const built = buildShowcase({ profile, rules, works, services, categories, items, free, ...choices })
  return { ...built, key: contentKey(built.data) }
}

export class ImageProblem extends Error {}
export async function drawImage({ fileId, size }: ShowcaseImage, mark: Watermark): Promise<Blob> {
  const file = await db.files.get(fileId)
  if (!file) throw new ImageProblem(fileId)
  try {
    if (size === 'chat') return await chatCopy(file.blob, CHAT_SIDE, mark)
    return isPlain(size) ? await plainCopy(file.blob, PLAIN_SIDE[size]) : await signedCopy(file.blob, COPY_SIDE[size], mark)
  } catch {
    throw new ImageProblem(file.name)
  }
}

/* ---------- connection: only on this device, outside Dexie so backups never carry the key ---------- */

const GITHUB = 'checkyart.github'
export type Connection = GithubTarget & { private: boolean }
export function getConnection(): Connection | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(GITHUB) ?? 'null') as Connection | null
    return v?.token && v.repo && v.branch ? v : undefined
  } catch {
    return undefined
  }
}
export const saveConnection = (c: Connection) => localStorage.setItem(GITHUB, JSON.stringify(c))
export const forgetConnection = () => localStorage.removeItem(GITHUB)

/* ---------- publishing: kept outside React, so changing page does not lose it ---------- */

export type Progress = { done: number; total: number }
let progress: Progress | undefined
const listeners = new Set<() => void>()
const setProgress = (p: Progress | undefined) => {
  progress = p
  listeners.forEach((l) => l())
}
const warn = (e: BeforeUnloadEvent) => e.preventDefault()
export const useProgress = () =>
  useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, () => progress)

/** Returns false when a publication is already running. */
export async function publish(target: GithubTarget, replace = false): Promise<boolean> {
  if (progress) return false
  setProgress({ done: 0, total: 0 })
  window.addEventListener('beforeunload', warn)
  try {
    const { data, images, key } = await buildFromDb()
    const { watermark } = await getChoices()
    const { sha } = await publishToGithub(target, {
      lastSha: (await getPublished())?.sha,
      replace,
      json: JSON.stringify(data),
      paths: [...images.keys()],
      render: async (path) => blobToBase64(await drawImage(images.get(path)!, watermark)),
      onProgress: (done, total) => setProgress({ done, total }),
    })
    await db.settings.put({ key: PUBLISHED, value: { at: data.updatedAt, key, sha } satisfies Published })
    return true
  } finally {
    window.removeEventListener('beforeunload', warn)
    setProgress(undefined)
  }
}

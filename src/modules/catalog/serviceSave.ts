/** Persist a service together with its ordered linked designs (existing + new uploads). */
import { t } from '@/i18n'
import { validatePrefix } from '@/db/codes'
import { applyPrefixRecode, RecodeCollisionError } from '@/db/recode'
import { deleteFiles, saveFile } from '@/db/files'
import { catalogRepo, deleteIfUnreferenced, isFileReferenced, servicesRepo, type NewServiceData } from '@/db/repos'
import type { Service, UUID } from '@/db/types'
import { remapOptionAssets } from '@/lib/serviceOptions'

type NamedBlob = Blob & { name?: string }

/** `key` is what add-ons and customizations of a not-yet-created design point at. */
export type LinkedInput = { existingId: UUID } | { newAsset: { key?: string; name: string; file?: NamedBlob } }

export interface PackageFileInput {
  id: UUID
  name: string
  /** Already stored file, or a new upload in `file`. */
  fileId?: UUID
  file?: NamedBlob
}
export interface PackageInput {
  id: UUID
  name: string
  description: string
  price: number
  included: boolean
  files: PackageFileInput[]
}

export interface ServiceSaveInput {
  /** Existing service id (edit) or undefined (create). */
  serviceId?: UUID
  data: Omit<NewServiceData, 'catalogItemIds' | 'coverFileId' | 'packages'>
  /** Ordered list shown in the form. */
  linked: LinkedInput[]
  /** Deliverables; undefined = leave them as they are. */
  packages?: PackageInput[]
  cover: { file?: Blob & { name?: string }; removed?: boolean }
}

/**
 * Order matters: (1) create/update the service (prefix is validated here, before any
 * asset code is reserved); (2) create the new designs with the form prefix, linked to
 * the service (create() appends them); (3) write the final form order last.
 */
export async function saveServiceWithDesigns(input: ServiceSaveInput): Promise<{ id: UUID; created: UUID[]; recoded: number }> {
  const current = input.serviceId ? await servicesRepo.get(input.serviceId) : undefined
  if (input.serviceId && !current) throw new Error(t('catalog.save.serviceNotFound'))
  if (!current || current.prefix !== input.data.prefix) {
    const err = await validatePrefix(input.data.prefix, { serviceId: current?.id })
    if (err) throw new Error(err)
  }
  const { addonGroups, customizables, ...plain } = input.data
  const oldCover = current?.coverFileId
  let coverFileId = input.cover.removed ? undefined : oldCover
  if (input.cover.file) coverFileId = await saveFile(input.cover.file, 'catalog', input.cover.file.name ?? 'cover')

  const existingIds = input.linked.flatMap((e) => ('existingId' in e ? [e.existingId] : []))
  // Prefix changed on an existing service: re-code its assets first, so new uploads
  // below continue the new sequence (YCH004 after YCH001–003).
  let recoded = 0
  if (current && current.prefix !== input.data.prefix) {
    try {
      recoded = (await applyPrefixRecode(current.id, existingIds, current.prefix, input.data.prefix)).moves.length
    } catch (e) {
      if (e instanceof RecodeCollisionError) throw new Error(t('data.codes.recodeClash', { codes: e.codes.join(', ') }))
      throw e
    }
  }
  let sid: UUID
  if (current) {
    await servicesRepo.update(current.id, { ...plain, coverFileId, catalogItemIds: existingIds })
    sid = current.id
  } else {
    sid = (await servicesRepo.create({ ...plain, coverFileId, catalogItemIds: existingIds })).id
  }

  const created: UUID[] = []
  const finalIds: UUID[] = []
  const idOf = new Map<string, UUID>()
  for (const e of input.linked) {
    if ('existingId' in e) {
      finalIds.push(e.existingId)
      idOf.set(e.existingId, e.existingId)
      continue
    }
    const f = e.newAsset.file
    const imageFileId = f ? await saveFile(f, 'catalog', f.name ?? 'design') : undefined
    const a = await catalogRepo.create(
      { name: e.newAsset.name.trim(), assetType: input.data.assetType, imageFileId },
      { prefix: input.data.prefix, serviceIds: [sid] },
    )
    created.push(a.id)
    finalIds.push(a.id)
    if (e.newAsset.key) idOf.set(e.newAsset.key, a.id)
  }
  // Options are written last: they may point at designs that got their id just now.
  const packages: Service['packages'] = input.packages && []
  for (const p of input.packages ?? []) {
    const files = []
    for (const f of p.files) {
      const fileId = f.fileId ?? (f.file && (await saveFile(f.file, 'package', f.name)))
      if (fileId) files.push({ id: f.id, name: f.name, fileId })
    }
    packages!.push({ ...p, files })
  }
  await servicesRepo.update(sid, {
    catalogItemIds: finalIds,
    ...('addonGroups' in input.data || 'customizables' in input.data
      ? remapOptionAssets({ addonGroups, customizables }, (id) => idOf.get(id))
      : {}),
    ...(packages ? { packages } : {}),
  })
  if (packages) {
    const kept = new Set(packages.flatMap((p) => p.files.map((f) => f.fileId)))
    for (const f of (current?.packages ?? []).flatMap((p) => p.files)) if (!kept.has(f.fileId)) await deleteIfUnreferenced(f.fileId)
  }
  if (oldCover && oldCover !== coverFileId && !(await isFileReferenced(oldCover))) await deleteFiles([oldCover])
  return { id: sid, created, recoded }
}

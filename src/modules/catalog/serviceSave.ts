/** Persist a service together with its ordered linked designs (existing + new uploads). */
import { t } from '@/i18n'
import { validatePrefix } from '@/db/codes'
import { applyPrefixRecode, RecodeCollisionError } from '@/db/recode'
import { deleteFiles, saveFile } from '@/db/files'
import { catalogRepo, isFileReferenced, servicesRepo, type NewServiceData } from '@/db/repos'
import type { UUID } from '@/db/types'

export type LinkedInput = { existingId: UUID } | { newAsset: { name: string; file?: Blob & { name?: string } } }

export interface ServiceSaveInput {
  /** Existing service id (edit) or undefined (create). */
  serviceId?: UUID
  data: Omit<NewServiceData, 'catalogItemIds' | 'coverFileId'>
  /** Ordered list shown in the form. */
  linked: LinkedInput[]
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
    await servicesRepo.update(current.id, { ...input.data, coverFileId, catalogItemIds: existingIds })
    sid = current.id
  } else {
    sid = (await servicesRepo.create({ ...input.data, coverFileId, catalogItemIds: existingIds })).id
  }

  const created: UUID[] = []
  const finalIds: UUID[] = []
  for (const e of input.linked) {
    if ('existingId' in e) {
      finalIds.push(e.existingId)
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
  }
  await servicesRepo.update(sid, { catalogItemIds: finalIds })
  if (oldCover && oldCover !== coverFileId && !(await isFileReferenced(oldCover))) await deleteFiles([oldCover])
  return { id: sid, created, recoded }
}

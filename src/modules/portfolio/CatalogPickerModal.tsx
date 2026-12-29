import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { ASSET_TYPE_LABEL } from '@/db/types'
import { membership, sortServices } from '@/modules/catalog/assets'
import { CatalogBrowser } from '@/modules/catalog/LinkedDesigns'
import { Button } from '@/ui/Button'
import { Modal } from '@/ui/Modal'
import type { ImportSource } from './usePortfolioImport'

/** Pick catalog designs to copy into the portfolio (the catalog is not changed). */
export function CatalogPickerModal({ onClose, onPick }: { onClose: () => void; onPick: (s: ImportSource[]) => void }) {
  const { t, tp } = useT()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const data = useLiveQuery(async () => {
    const [items, services, categories] = await Promise.all([db.catalogItems.toArray(), db.services.toArray(), db.categories.toArray()])
    return { items: items.filter((i) => i.imageFileId), services, categories }
  }, [])
  const member = useMemo(() => membership(data?.services ?? [], data?.categories ?? []), [data])

  const confirm = () => {
    onPick(
      (data?.items ?? [])
        .filter((i) => picked.has(i.id))
        .map((i) => ({
          name: i.name,
          title: i.name,
          tags: [ASSET_TYPE_LABEL[i.assetType]],
          blob: async () => (await db.files.get(i.imageFileId!))?.blob,
        })),
    )
    onClose()
  }

  return (
    <Modal
      open
      size="xl"
      title={t('portfolio.fromCatalog')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={!picked.size} onClick={confirm}>
            {picked.size ? tp('portfolio.addPicked', picked.size) : t('common.add')}
          </Button>
        </>
      }
    >
      {data && (
        <CatalogBrowser
          items={data.items}
          hint={t('portfolio.fromCatalogHint')}
          member={member}
          services={sortServices(data.services, data.categories)}
          linkedIds={picked}
          onToggle={(id) =>
            setPicked((s) => {
              const next = new Set(s)
              if (!next.delete(id)) next.add(id)
              return next
            })
          }
        />
      )}
    </Modal>
  )
}

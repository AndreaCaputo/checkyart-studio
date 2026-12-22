import { useT } from '@/i18n'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { PageHeader } from '@/ui/PageHeader'
import { CatalogPage } from './CatalogPage'
import { ServiceEditor } from './ServiceEditor'
import { ServicesPage } from './ServicesPage'

const seg = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-5 min-h-11 inline-flex items-center text-sm font-semibold transition-colors ${
    isActive ? 'bg-deep-purple text-on-accent shadow-sm' : 'text-ink-soft hover:text-deep-purple'
  }`

/**
 * Catalog (assets) + Services. Mounted at `catalog/*`.
 *   /catalog                       assets (?new=1&category=ych|custom|badge|<id>&service=<id>, ?asset=<id>, ?view=all)
 *   /catalog/services              services by category (?category=<id|ych|custom|badge>)
 *   /catalog/services/new          New Service (?category=<id>)
 *   /catalog/services/:id          Edit Service
 */
export function CatalogModule() {
  const { t } = useT()
  // The service editor is a full page with its own header.
  const editing = /^\/catalog\/services\/./.test(useLocation().pathname)
  return (
    <div>
      {!editing && <PageHeader
        eyebrow={t('catalog.module.eyebrow')}
        title={t('catalog.module.title')}
        description={t('catalog.module.description')}
        actions={
          <nav className="inline-flex gap-1 rounded-full bg-lavender-light p-1" aria-label={t('catalog.module.navLabel')}>
            <NavLink to="/catalog" end className={seg}>
              {t('catalog.module.tabAssets')}
            </NavLink>
            <NavLink to="/catalog/services" className={seg}>
              {t('catalog.module.tabServices')}
            </NavLink>
          </nav>
        }
      />}
      <Routes>
        <Route index element={<CatalogPage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="services/new" element={<ServiceEditor key="new" />} />
        <Route path="services/:id" element={<ServiceEditor />} />
        <Route path="*" element={<CatalogPage />} />
      </Routes>
    </div>
  )
}

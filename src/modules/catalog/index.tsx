import { NavLink, Route, Routes } from 'react-router-dom'
import { PageHeader } from '@/ui/PageHeader'
import { CatalogPage } from './CatalogPage'
import { ServicesPage } from './ServicesPage'

const seg = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-5 h-10 inline-flex items-center text-sm font-semibold transition-colors ${
    isActive ? 'bg-deep-purple text-white shadow-sm' : 'text-ink-soft hover:text-deep-purple'
  }`

/** Catalog (visual gallery of designs) + Services (sellable offers). Mounted at `catalog/*`. */
export function CatalogModule() {
  return (
    <div>
      <PageHeader
        eyebrow="Gallery"
        title="Catalog"
        description="Il tuo archivio creativo: design, emote e badge, separati dalle commissioni."
        actions={
          <nav className="inline-flex gap-1 rounded-full bg-lavender-light p-1" aria-label="Sezioni catalogo">
            <NavLink to="/catalog" end className={seg}>
              Designs
            </NavLink>
            <NavLink to="/catalog/services" className={seg}>
              Services
            </NavLink>
          </nav>
        }
      />
      <Routes>
        <Route index element={<CatalogPage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="*" element={<CatalogPage />} />
      </Routes>
    </div>
  )
}

import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './Layout'
import { UpdatePrompt } from './UpdatePrompt'
import { DashboardPage } from '@/modules/dashboard/DashboardPage'
import { SettingsPage } from '@/modules/settings/SettingsPage'
import { ClientsModule } from '@/modules/clients'
import { CatalogModule } from '@/modules/catalog'
import { CommissionsModule } from '@/modules/commissions'
import { PortfolioPage } from '@/modules/portfolio/PortfolioPage'
import { ShowcasePage } from '@/modules/showcase/ShowcasePage'
import { ShowcasePreviewPage } from '@/modules/showcase/ShowcasePreview'
import { PageErrorBoundary } from './PageErrorBoundary'
import { AnalysisPage } from '@/modules/analysis/AnalysisPage'
import { WhatsNewPage } from './WhatsNewPage'
import { ToolboxPage } from '@/modules/toolbox/ToolboxPage'
import { TemplateModule } from '@/modules/templates'
import { SlicerModule } from '@/modules/slicer'
import { ExportModule } from '@/modules/export'
import { PreviewModule } from '@/modules/preview'
import { ToastProvider } from '@/ui/Toast'
import { useLang } from '@/i18n'
import { useThemeSync } from './theme'

/**
 * Route map (query params are the contract between modules):
 *   /commissions/*                 Commissions (list, /new, /:id)
 *   /clients/*                     Clients (list, /:id)
 *   /catalog/*                     Catalog + Services
 *   /portfolio                     Portfolio
 *   /showcase                      Public site: what to show, signature, publishing (/showcase/preview = client view)
 *   /analysis                      Analysis (business overview)
 *   /toolbox                       Toolbox hub
 *   /toolbox/template?order=ID     Template Generator (manual without ?order, ?template=ID to reopen)
 *   /toolbox/slicer?template=ID    Auto-Slicer (?order=ID also accepted)
 *   /toolbox/export?set=ID         Export & Packager for a SliceSet
 *   /toolbox/preview?set=ID        Preview Generator (?order=ID also accepted)
 */
export function App() {
  useThemeSync()
  // Remount the routed tree on a language switch, so memoised labels and module-level
  // formatters can never show the old language (the URL is kept by HashRouter).
  const lang = useLang()
  return (
    <ToastProvider>
      <UpdatePrompt />
      <HashRouter key={lang}>
        <Routes>
          <Route path="showcase/preview" element={<PageErrorBoundary><ShowcasePreviewPage /></PageErrorBoundary>} />
          <Route path="portfolio/preview" element={<Navigate to="/showcase/preview" replace />} />
          <Route element={<Layout />}>
            <Route index element={<DashboardPage />} />
            <Route path="commissions/*" element={<CommissionsModule />} />
            <Route path="clients/*" element={<ClientsModule />} />
            <Route path="catalog/*" element={<CatalogModule />} />
            <Route path="portfolio" element={<PortfolioPage />} />
            <Route path="showcase" element={<ShowcasePage />} />
            <Route path="analysis" element={<AnalysisPage />} />
            <Route path="novita" element={<WhatsNewPage />} />
            <Route path="toolbox" element={<ToolboxPage />} />
            <Route path="toolbox/template/*" element={<TemplateModule />} />
            <Route path="toolbox/slicer/*" element={<SlicerModule />} />
            <Route path="toolbox/export/*" element={<ExportModule />} />
            <Route path="toolbox/preview/*" element={<PreviewModule />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </ToastProvider>
  )
}

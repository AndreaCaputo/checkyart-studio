import { Outlet, useLocation } from 'react-router-dom'
import { PageErrorBoundary } from './PageErrorBoundary'
import { MobileTabBar, Sidebar } from './Sidebar'
import { TopBar } from './TopBar'

export { NAV, SETTINGS_NAV, type NavItem } from './nav'

/**
 * VGen-style shell:
 *   <768px      top bar + bottom tab bar (6 sections; Settings in the avatar menu)
 *   768–1439px  72px icon rail with small labels + top bar
 *   ≥1440px     224px sidebar with labels + top bar
 */
export function Layout() {
  const location = useLocation()
  return (
    <div className="min-h-dvh flex">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar />
        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-8 pb-28 md:pb-12">
          <PageErrorBoundary key={location.pathname}>
            <Outlet />
          </PageErrorBoundary>
        </main>
      </div>
      <MobileTabBar />
    </div>
  )
}

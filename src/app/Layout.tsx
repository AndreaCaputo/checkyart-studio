import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { PageErrorBoundary } from './PageErrorBoundary'
import { LayoutDashboard, ClipboardList, Users, Images, Wrench, Settings } from 'lucide-react'
import type { ComponentType } from 'react'

export interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/commissions', label: 'Commissions', icon: ClipboardList },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/catalog', label: 'Catalog', icon: Images },
  { to: '/toolbox', label: 'Toolbox', icon: Wrench },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function Logo() {
  return (
    <NavLink to="/" className="flex items-center gap-2.5 shrink-0" aria-label="Checkyart Studio — Dashboard">
      <img src="./favicon.svg" alt="" className="size-9" />
      <span className="leading-none">
        <span className="block font-display text-xl font-semibold tracking-tight">Checkyart</span>
        <span className="block text-[10px] font-bold uppercase tracking-[0.3em] text-deep-purple">Studio</span>
      </span>
    </NavLink>
  )
}

export function Layout() {
  const location = useLocation()
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-30 bg-canvas/85 backdrop-blur-md border-b border-line">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <Logo />
          <nav className="hidden md:flex items-center gap-1" aria-label="Navigazione principale">
            {NAV.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-full text-sm font-semibold transition-colors ${
                    isActive ? 'bg-lavender text-deep-purple' : 'text-ink-soft hover:text-ink hover:bg-lavender-light'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-8 pb-28 md:pb-12">
        <PageErrorBoundary key={location.pathname}>
          <Outlet />
        </PageErrorBoundary>
      </main>

      {/* Compact touch-friendly tab bar for small screens */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-line pb-safe"
        aria-label="Navigazione principale"
      >
        <div className="grid grid-cols-6">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold ${
                  isActive ? 'text-deep-purple' : 'text-ink-soft'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`grid place-items-center h-7 w-12 rounded-full ${isActive ? 'bg-lavender' : ''}`}>
                    <Icon className="size-5" />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}

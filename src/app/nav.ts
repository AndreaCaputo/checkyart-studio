import { LayoutDashboard, ClipboardList, Users, Images, Palette, ChartColumn, Wrench, Settings } from 'lucide-react'
import type { ComponentType } from 'react'
import type { TKey } from '@/i18n'

export interface NavItem {
  to: string
  /** Dictionary key; translate where rendered with t(item.labelKey). */
  labelKey: TKey
  icon: ComponentType<{ className?: string }>
  /** Not in the mobile tab bar (six fit): reached from the avatar menu there. */
  menuOnMobile?: boolean
}

/** Main sections (sidebar top, mobile tab bar). */
export const NAV: NavItem[] = [
  { to: '/', labelKey: 'app.nav.dashboard', icon: LayoutDashboard },
  { to: '/commissions', labelKey: 'app.nav.commissions', icon: ClipboardList },
  { to: '/clients', labelKey: 'app.nav.clients', icon: Users },
  { to: '/catalog', labelKey: 'app.nav.catalog', icon: Images },
  { to: '/portfolio', labelKey: 'app.nav.portfolio', icon: Palette, menuOnMobile: true },
  { to: '/analysis', labelKey: 'app.nav.analysis', icon: ChartColumn },
  { to: '/toolbox', labelKey: 'app.nav.toolbox', icon: Wrench },
]

/** Pinned at the bottom of the sidebar; on mobile reached from the avatar menu. */
export const SETTINGS_NAV: NavItem = { to: '/settings', labelKey: 'app.nav.settings', icon: Settings }

import { LayoutDashboard, ClipboardList, Users, Images, Palette, Store, ChartColumn, Wrench, Settings } from 'lucide-react'
import type { ComponentType } from 'react'
import type { TKey } from '@/i18n'

export interface NavItem {
  to: string
  /** Dictionary key; translate where rendered with t(item.labelKey). */
  labelKey: TKey
  icon: ComponentType<{ className?: string }>
  /** Not in the mobile tab bar (six fit): reached from the avatar menu there. */
  menuOnMobile?: boolean
  /** Sidebar heading above this item: it starts a group. */
  groupKey?: TKey
}

/** Main sections (sidebar top, mobile tab bar). */
export const NAV: NavItem[] = [
  { to: '/', labelKey: 'app.nav.dashboard', icon: LayoutDashboard },
  { to: '/commissions', labelKey: 'app.nav.commissions', icon: ClipboardList, groupKey: 'app.nav.group.work' },
  { to: '/clients', labelKey: 'app.nav.clients', icon: Users },
  { to: '/catalog', labelKey: 'app.nav.catalog', icon: Images, groupKey: 'app.nav.group.shop' },
  { to: '/portfolio', labelKey: 'app.nav.portfolio', icon: Palette, menuOnMobile: true },
  { to: '/showcase', labelKey: 'app.nav.showcase', icon: Store, menuOnMobile: true },
  { to: '/analysis', labelKey: 'app.nav.analysis', icon: ChartColumn, groupKey: 'app.nav.group.studio' },
  { to: '/toolbox', labelKey: 'app.nav.toolbox', icon: Wrench },
]

/** Pinned at the bottom of the sidebar; on mobile reached from the avatar menu. */
export const SETTINGS_NAV: NavItem = { to: '/settings', labelKey: 'app.nav.settings', icon: Settings }

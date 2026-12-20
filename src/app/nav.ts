import { LayoutDashboard, ClipboardList, Users, Images, ChartColumn, Wrench, Settings } from 'lucide-react'
import type { ComponentType } from 'react'

export interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
}

/** Main sections (sidebar top, mobile tab bar). */
export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/commissions', label: 'Commissions', icon: ClipboardList },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/catalog', label: 'Catalog', icon: Images },
  { to: '/analysis', label: 'Analysis', icon: ChartColumn },
  { to: '/toolbox', label: 'Toolbox', icon: Wrench },
]

/** Pinned at the bottom of the sidebar; on mobile reached from the avatar menu. */
export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Settings', icon: Settings }

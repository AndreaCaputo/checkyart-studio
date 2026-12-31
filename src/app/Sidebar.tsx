import { Fragment } from 'react'
import { NavLink } from 'react-router-dom'
import { useT } from '@/i18n'
import { NAV, SETTINGS_NAV, type NavItem } from './nav'

/** Logo: full wordmark on the wide sidebar, mark only on the icon rail / mobile. */
export function Logo({ compact = false }: { compact?: boolean }) {
  const { t } = useT()
  return (
    <NavLink
      to="/"
      className="flex items-center gap-2.5 shrink-0 rounded-xl min-h-11"
      aria-label={t('app.logo.aria')}
    >
      <img src="./favicon.svg" alt="" className="size-9" />
      {!compact && (
        <span className="hidden min-[1440px]:grid leading-none" aria-hidden>
          <span className="font-display text-[1.45rem] font-semibold tracking-tight text-ink">
            Checky<em className="text-[1.65rem] font-medium text-deep-purple">art</em>
          </span>
          {/* 1px: optical alignment of the S under the curve of the C */}
          <span className="ml-px text-[10px] font-bold uppercase tracking-[0.3em] text-deep-purple">Studio</span>
        </span>
      )}
    </NavLink>
  )
}

function SideLink({ item }: { item: NavItem }) {
  const { t } = useT()
  const { to, labelKey, icon: Icon } = item
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `group flex flex-col items-center justify-center gap-1 rounded-2xl min-h-14 px-1 py-1.5 text-[10px] font-semibold transition-colors
         min-[1440px]:flex-row min-[1440px]:justify-start min-[1440px]:gap-3 min-[1440px]:min-h-11 min-[1440px]:rounded-full min-[1440px]:px-4 min-[1440px]:py-2 min-[1440px]:text-sm ${
           isActive
             ? 'text-deep-purple min-[1440px]:bg-lavender'
             : 'text-ink-soft hover:text-ink min-[1440px]:hover:bg-lavender-light'
         }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`grid place-items-center h-8 w-12 rounded-full transition-colors min-[1440px]:h-auto min-[1440px]:w-auto min-[1440px]:bg-transparent ${
              isActive ? 'bg-lavender' : 'group-hover:bg-lavender-light'
            }`}
          >
            <Icon className="size-5" />
          </span>
          <span className="leading-tight text-center min-[1440px]:text-left">{t(labelKey)}</span>
        </>
      )}
    </NavLink>
  )
}

/** md–1439px: 72px icon rail with small labels. ≥1440px: 224px sidebar. Hidden on mobile. */
export function Sidebar() {
  const { t } = useT()
  return (
    <aside className="hidden md:flex sticky top-0 h-dvh w-[72px] min-[1440px]:w-56 shrink-0 flex-col border-r border-line bg-surface/70 backdrop-blur-md">
      <div className="flex h-16 items-center justify-center min-[1440px]:justify-start min-[1440px]:px-5 shrink-0">
        <Logo />
      </div>
      <nav
        className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 py-3 min-[1440px]:px-3"
        aria-label={t('app.nav.aria')}
      >
        {NAV.map((item) => (
          <Fragment key={item.to}>
            {item.groupKey && (
              <p className="mt-2 border-t border-line pt-2 min-[1440px]:mt-3 min-[1440px]:border-0 min-[1440px]:px-4 min-[1440px]:pb-1 min-[1440px]:pt-1">
                <span className="hidden text-xs font-bold uppercase tracking-[0.12em] text-ink-soft min-[1440px]:block">{t(item.groupKey)}</span>
              </p>
            )}
            <SideLink item={item} />
          </Fragment>
        ))}
      </nav>
      <div className="border-t border-line px-2 py-3 min-[1440px]:px-3">
        <SideLink item={SETTINGS_NAV} />
      </div>
    </aside>
  )
}

/** <768px: bottom tab bar with the 6 main sections (Portfolio and Settings live in the avatar menu). */
export function MobileTabBar() {
  const { t } = useT()
  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-line pb-safe"
      aria-label={t('app.nav.aria')}
    >
      <div className="grid grid-cols-6">
        {NAV.filter((n) => !n.menuOnMobile).map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 min-h-14 text-[10px] font-semibold ${
                isActive ? 'text-deep-purple' : 'text-ink-soft'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className={`grid place-items-center h-7 w-12 max-w-full rounded-full ${isActive ? 'bg-lavender' : ''}`}>
                  <Icon className="size-5" />
                </span>
                <span className="max-w-full truncate px-0.5">{t(labelKey)}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

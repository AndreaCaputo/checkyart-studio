import { AvatarMenu } from './AvatarMenu'
import { Clock } from './Clock'
import { GlobalSearch, MobileSearchButton } from './GlobalSearch'
import { Logo } from './Sidebar'
import { StudioStatusMenu } from './StudioStatus'

/** Sticky bar in the content column: search · clock · studio status · avatar. */
export function TopBar() {
  return (
    <header className="sticky top-0 z-30 bg-canvas/85 backdrop-blur-md border-b border-line">
      <div className="mx-auto max-w-7xl h-16 px-4 sm:px-6 flex items-center gap-2 sm:gap-3">
        <div className="md:hidden">
          <Logo compact />
        </div>
        <div className="hidden md:flex flex-1 min-w-0">
          <GlobalSearch />
        </div>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-3 shrink-0">
          <div className="md:hidden">
            <MobileSearchButton />
          </div>
          <Clock />
          <StudioStatusMenu />
          <AvatarMenu />
        </div>
      </div>
    </header>
  )
}

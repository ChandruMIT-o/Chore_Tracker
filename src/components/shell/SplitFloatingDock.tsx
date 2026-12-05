import { BarChart3, Home, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react'
import { motion } from 'motion/react'
import { AURA_PALETTES, SPRINGS, type AuraTone } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'

export type ShellRoute = 'home' | 'balance' | 'crew' | 'settings'

interface SplitFloatingDockProps {
  activeRoute: ShellRoute
  onSelectRoute: (route: ShellRoute) => void
  approveOpen: boolean
  pendingCount: number
  unreadAlertsCount?: number
  onToggleApprove: () => void
  aura: AuraTone
  altDayBg?: boolean
}

const ROUTES: { id: ShellRoute; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'balance', label: 'Balance', icon: BarChart3 },
  { id: 'crew', label: 'Crew', icon: Users },
  { id: 'settings', label: 'Rules', icon: SlidersHorizontal },
]

export function SplitFloatingDock({
  activeRoute,
  onSelectRoute,
  approveOpen,
  pendingCount,
  unreadAlertsCount = 0,
  onToggleApprove,
  aura,
  altDayBg = false,
}: SplitFloatingDockProps) {
  const palette = AURA_PALETTES[aura]
  const activeIndex = Math.max(
    0,
    ROUTES.findIndex((r) => r.id === activeRoute)
  )

  return (
    <div
      className={cn(
        'pointer-events-none fixed sm:absolute inset-x-0 bottom-0 z-40 mx-auto max-w-md px-3.5 pb-[calc(0.9rem+env(safe-area-inset-bottom))] pt-4 bg-linear-to-t to-transparent transition-colors duration-200',
        altDayBg
          ? 'from-[#FAF2E4] via-[#FAF2E4]/85'
          : 'from-[#F5F4FA] via-[#F5F4FA]/85'
      )}
    >
      <div className="pointer-events-auto flex items-center gap-2">
        {/* Left Obsidian Capsule */}
        <nav
          aria-label="Main Navigation"
          className="obsidian-dock relative grid h-[66px] flex-1 grid-cols-4 items-center rounded-full p-1.5"
        >
          <div className="pointer-events-none absolute inset-1.5">
            <motion.div
              animate={{ x: `${activeIndex * 100}%` }}
              transition={SPRINGS.liquid}
              className="h-full w-1/4 rounded-full bg-white shadow-sm will-change-transform"
            />
          </div>

          {ROUTES.map((item) => {
            const Icon = item.icon
            const isActive = activeRoute === item.id

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (!isActive) {
                    haptics.tick()
                    onSelectRoute(item.id)
                  }
                }}
                className={cn(
                  'relative z-10 flex h-full flex-col items-center justify-center gap-0.5 rounded-full px-1 transition-colors duration-150',
                  isActive ? 'text-[#111116]' : 'text-white/60 active:text-white'
                )}
              >
                <span className="relative">
                  <Icon className="h-[17px] w-[17px] shrink-0 stroke-[2.3]" />
                  {item.id === 'crew' && unreadAlertsCount > 0 && (
                    <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#B8F34E] ring-2 ring-[#14141B]" />
                  )}
                </span>
                <span className="text-[10px] font-extrabold tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            )
          })}
        </nav>

        {/* Right Detached Approve Queue Button (replaces + icon) */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.91 }}
          transition={SPRINGS.snappy}
          onClick={() => {
            haptics.tap()
            onToggleApprove()
          }}
          aria-label="Open Approval Queue"
          style={{
            backgroundColor: approveOpen
              ? '#14141B'
              : pendingCount > 0
                ? '#14141B'
                : palette.accentHex,
          }}
          className="relative flex h-[66px] px-4 shrink-0 items-center justify-center gap-2 rounded-full text-white shadow-[0_14px_28px_-6px_rgba(17,17,22,0.3)] transition-colors duration-150 will-change-transform"
        >
          <span className="pointer-events-none absolute inset-0 rounded-full border border-white/25" />

          <ShieldCheck
            className={cn(
              'h-5 w-5 stroke-[2.4]',
              pendingCount > 0 ? 'text-[#B8F34E]' : 'text-white'
            )}
          />
          <span className="text-xs font-extrabold tracking-tight">Approve</span>

          {/* Live Pending Approvals Count Badge */}
          {pendingCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#B8F34E] px-1.5 text-[11px] font-extrabold tabular-nums text-[#111116]">
              {pendingCount}
            </span>
          )}
        </motion.button>
      </div>
    </div>
  )
}

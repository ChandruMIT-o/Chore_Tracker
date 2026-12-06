import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { SPRINGS, type AuraTone } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { AmbientAura } from './AmbientAura'
import { SplitFloatingDock, type ShellRoute } from './SplitFloatingDock'

interface AppShellProps {
  activeRoute: ShellRoute
  direction: number
  onChangeRoute: (next: ShellRoute) => void
  aura: AuraTone
  altDayBg?: boolean
  approveOpen: boolean
  pendingCount: number
  unreadAlertsCount?: number
  onToggleApprove: () => void
  drawerContent?: ReactNode
  topBanner?: ReactNode
  modal?: ReactNode
  children: ReactNode
}

export function AppShell({
  activeRoute,
  direction,
  onChangeRoute,
  aura,
  altDayBg = false,
  approveOpen,
  pendingCount,
  unreadAlertsCount = 0,
  onToggleApprove,
  drawerContent,
  topBanner,
  modal,
  children,
}: AppShellProps) {
  return (
    <div
      className={cn(
        'min-h-dvh w-full sm:py-6 flex justify-center transition-colors duration-200',
        altDayBg ? 'bg-[#ECE1CE]' : 'bg-[#E8E6F2]'
      )}
    >
      <div
        className={cn(
          'relative flex min-h-dvh sm:min-h-[820px] w-full max-w-md flex-col sm:rounded-[44px] sm:shadow-[0_32px_80px_-20px_rgba(17,17,22,0.25)] sm:border sm:border-white/80 overflow-hidden transition-colors duration-200',
          altDayBg ? 'bg-[#FAF2E4]' : 'bg-[#F5F4FA]'
        )}
      >
        <AmbientAura tone={aura} />
        {topBanner}

        {/* Main Viewport */}
        <main className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden no-scrollbar px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-28">
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={activeRoute}
              custom={direction}
              variants={{
                enter: (dir: number) => ({ opacity: 0, x: dir * 18 }),
                center: { opacity: 1, x: 0 },
                exit: (dir: number) => ({ opacity: 0, x: dir * -18 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.12, ease: [0.2, 0, 0, 1] }}
              className="space-y-2 will-change-transform"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Floating Approval Drawer */}
        <AnimatePresence>
          {approveOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
                onClick={onToggleApprove}
                className="fixed sm:absolute inset-0 z-30 bg-[#111116]/40"
              />
              <motion.div
                initial={{ opacity: 0, y: 26, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.97 }}
                transition={SPRINGS.collapse}
                className="fixed sm:absolute inset-x-3.5 bottom-[calc(5.8rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[calc(28rem-1.75rem)] rounded-[34px] bg-[#14141B] p-5 text-white shadow-2xl border border-white/12 will-change-transform"
              >
                {drawerContent}
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Split Floating Dock with Approve Button */}
        <SplitFloatingDock
          activeRoute={activeRoute}
          onSelectRoute={onChangeRoute}
          approveOpen={approveOpen}
          pendingCount={pendingCount}
          unreadAlertsCount={unreadAlertsCount}
          onToggleApprove={onToggleApprove}
          aura={aura}
          altDayBg={altDayBg}
        />

        {modal}
      </div>
    </div>
  )
}

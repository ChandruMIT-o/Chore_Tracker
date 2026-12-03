import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { SPRINGS, type AuraTone } from '../../design-system/tokens'
import { AmbientAura } from './AmbientAura'
import { SplitFloatingDock, type ShellRoute } from './SplitFloatingDock'

interface AppShellProps {
  activeRoute: ShellRoute
  direction: number
  onChangeRoute: (next: ShellRoute) => void
  aura: AuraTone
  orbOpen: boolean
  onToggleOrb: () => void
  drawerContent?: ReactNode
  children: ReactNode
}

export function AppShell({
  activeRoute,
  direction,
  onChangeRoute,
  aura,
  orbOpen,
  onToggleOrb,
  drawerContent,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-dvh w-full bg-[#E8E6F2] sm:py-6 flex justify-center">
      <div className="relative flex min-h-dvh sm:min-h-[820px] w-full max-w-md flex-col bg-[#F5F4FA] sm:rounded-[44px] sm:shadow-[0_32px_80px_-20px_rgba(17,17,22,0.25)] sm:border sm:border-white/80 overflow-hidden">
        {/* Zero-cost GPU Radial Aura */}
        <AmbientAura tone={aura} />

        {/* Main Viewport — Date Selector sits right at the very top of Home */}
        <main className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden no-scrollbar px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-28">
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={activeRoute}
              custom={direction}
              variants={{
                enter: (dir: number) => ({
                  opacity: 0,
                  x: dir * 20,
                }),
                center: {
                  opacity: 1,
                  x: 0,
                },
                exit: (dir: number) => ({
                  opacity: 0,
                  x: dir * -20,
                }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-2 will-change-transform"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Floating Action Capsule (Triggered by Detached + Orb) */}
        <AnimatePresence>
          {orbOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                onClick={onToggleOrb}
                className="fixed sm:absolute inset-0 z-30 bg-[#111116]/35"
              />
              <motion.div
                initial={{ opacity: 0, y: 32, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 24, scale: 0.96 }}
                transition={SPRINGS.liquid}
                className="fixed sm:absolute inset-x-3.5 bottom-[calc(5.8rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[calc(28rem-1.75rem)] rounded-[34px] bg-[#14141B] p-6 text-white shadow-2xl border border-white/12 will-change-transform"
              >
                {drawerContent}
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* 120fps Split Floating Dock */}
        <SplitFloatingDock
          activeRoute={activeRoute}
          onSelectRoute={onChangeRoute}
          orbOpen={orbOpen}
          onToggleOrb={onToggleOrb}
          aura={aura}
        />
      </div>
    </div>
  )
}

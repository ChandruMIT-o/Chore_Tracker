import { ChevronDown } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import { SurfaceCard } from '../ui/SurfaceCard'

export type AttentionState = 'urgent-me' | 'attention' | 'calm'

interface CollapsibleSectionCardProps {
  title: string
  subtitle: string
  icon: ReactNode
  iconBgClass: string
  open: boolean
  onToggleOpen: () => void
  attentionState: AttentionState
  attentionLabel: string
  children: ReactNode
}

export function CollapsibleSectionCard({
  title,
  subtitle,
  icon,
  iconBgClass,
  open,
  onToggleOpen,
  attentionState,
  attentionLabel,
  children,
}: CollapsibleSectionCardProps) {
  const needsAttention = attentionState === 'urgent-me' || attentionState === 'attention'

  return (
    <SurfaceCard
      className={cn(
        'p-0 transition-colors',
        attentionState === 'urgent-me' && 'ring-2 ring-[#5E5CE6]/35'
      )}
    >
      {/* Tappable Collapsible Header */}
      <button
        type="button"
        onClick={() => {
          haptics.tick()
          onToggleOpen()
        }}
        className="flex w-full items-center justify-between gap-3 p-5 text-left active:bg-[#111116]/[0.02]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative shrink-0">
            <div
              className={cn(
                'flex h-12 w-12 items-center justify-center rounded-2xl',
                iconBgClass
              )}
            >
              {icon}
            </div>
            {/* Attention Dot on Section Icon */}
            {needsAttention && (
              <span
                className={cn(
                  'absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ring-2 ring-white',
                  attentionState === 'urgent-me' ? 'bg-[#5E5CE6]' : 'bg-[#FF7A21]'
                )}
              >
                <span
                  className={cn(
                    'h-full w-full animate-ping rounded-full opacity-75',
                    attentionState === 'urgent-me' ? 'bg-[#5E5CE6]' : 'bg-[#FF7A21]'
                  )}
                />
              </span>
            )}
          </div>

          <div className="min-w-0">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[#111116]">
              {title}
            </h2>
            <p className="mt-0.5 truncate text-xs font-semibold text-[#646373]">{subtitle}</p>
          </div>
        </div>

        {/* Right Attention Indicator Pill + Chevron */}
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold',
              attentionState === 'urgent-me'
                ? 'bg-[#5E5CE6] text-white shadow-xs'
                : attentionState === 'attention'
                  ? 'bg-[#FFF0E5] text-[#C85000]'
                  : 'bg-[#F5F4FA] text-[#646373]'
            )}
          >
            {needsAttention && (
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  attentionState === 'urgent-me' ? 'bg-white' : 'bg-[#FF7A21]'
                )}
              />
            )}
            <span>{attentionLabel}</span>
          </span>

          <motion.span
            animate={{ rotate: open ? 180 : 0 }}
            transition={SPRINGS.collapse}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F4FA] text-[#111116]"
          >
            <ChevronDown className="h-4 w-4 stroke-[2.5]" />
          </motion.span>
        </div>
      </button>

      {/* Snappy Collapsible Body */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRINGS.collapse}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 pt-0.5 space-y-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </SurfaceCard>
  )
}

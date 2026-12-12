import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import { SmoothCollapse } from '../ui/SmoothCollapse'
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
        'p-0 transition-colors duration-150',
        attentionState === 'urgent-me' && 'ring-1.5 ring-[#5856D6]/30'
      )}
    >
      {/* Tappable Collapsible Header */}
      <button
        type="button"
        onClick={() => {
          haptics.tick()
          onToggleOpen()
        }}
        className="flex w-full items-center justify-between gap-3 p-4 sm:p-5 text-left active:bg-[#171821]/[0.025] transition-colors duration-75"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative shrink-0">
            <div
              className={cn(
                'flex h-11 w-11 items-center justify-center rounded-2xl',
                iconBgClass
              )}
            >
              {icon}
            </div>
            {/* Crisp static attention dot (no continuous animate-ping GPU wakeup) */}
            {needsAttention && (
              <span
                className={cn(
                  'absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white',
                  attentionState === 'urgent-me' ? 'bg-[#5856D6]' : 'bg-[#EA7A38]'
                )}
              />
            )}
          </div>

          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[#171821]">
              {title}
            </h2>
            <p className="mt-0.5 truncate text-xs font-semibold text-[#66687A]">{subtitle}</p>
          </div>
        </div>

        {/* Right Attention Indicator Pill + Chevron */}
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold',
              attentionState === 'urgent-me'
                ? 'bg-[#5856D6] text-white shadow-xs'
                : attentionState === 'attention'
                  ? 'bg-[#FDF1E8] text-[#B84B0F]'
                  : 'bg-[#F1F0EC] text-[#66687A]'
            )}
          >
            {needsAttention && (
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  attentionState === 'urgent-me' ? 'bg-[#A8E86C]' : 'bg-[#EA7A38]'
                )}
              />
            )}
            <span>{attentionLabel}</span>
          </span>

          <span
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F0EC] text-[#171821] transition-transform duration-150 ease-out',
              open && 'rotate-180'
            )}
          >
            <ChevronDown className="h-4 w-4 stroke-[2.5]" />
          </span>
        </div>
      </button>

      {/* GPU-friendly CSS Grid Collapsible Body */}
      <SmoothCollapse open={open}>
        <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-0.5 space-y-3">{children}</div>
      </SmoothCollapse>
    </SurfaceCard>
  )
}

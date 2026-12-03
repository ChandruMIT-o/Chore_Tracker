import { motion } from 'motion/react'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'

interface Option<T extends string> {
  id: T
  label: string
}

interface SegmentedPillProps<T extends string> {
  options: Option<T>[]
  value: T
  onChange: (next: T) => void
  layoutGroupId: string
}

export function SegmentedPill<T extends string>({
  options,
  value,
  onChange,
  layoutGroupId,
}: SegmentedPillProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  )

  return (
    <div
      data-group={layoutGroupId}
      className="relative grid w-full rounded-full bg-[#111116]/[0.06] p-1.5 border border-white/70"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {/* Pure GPU translateX pill — zero layout measurement lag */}
      <div className="pointer-events-none absolute inset-1.5">
        <motion.div
          animate={{ x: `${activeIndex * 100}%` }}
          transition={SPRINGS.liquid}
          style={{ width: `${100 / options.length}%` }}
          className="h-full rounded-full bg-[#14141B] shadow-sm will-change-transform"
        />
      </div>

      {options.map((option) => {
        const active = option.id === value
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => {
              if (!active) {
                haptics.tick()
                onChange(option.id)
              }
            }}
            className={cn(
              'relative z-10 rounded-full py-3.5 text-sm font-extrabold transition-colors duration-150',
              active ? 'text-white' : 'text-[#646373]'
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

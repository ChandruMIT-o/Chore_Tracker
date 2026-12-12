import { motion, type HTMLMotionProps } from 'motion/react'
import type { HTMLAttributes } from 'react'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'

interface SurfaceCardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean
  tone?: 'glass' | 'ink' | 'tinted'
  tintClassName?: string
}

export function SurfaceCard({
  children,
  className,
  interactive = false,
  tone = 'glass',
  tintClassName,
  onClick,
  ...props
}: SurfaceCardProps) {
  const toneStyles = {
    glass: 'glass-card border border-[#171821]/[0.06] text-[#171821]',
    ink: 'bg-[#171821] border border-white/10 text-white shadow-xl shadow-[#171821]/18',
    tinted: cn('border border-white/80 text-[#171821]', tintClassName ?? 'bg-[#EEEEFC]'),
  }

  const sharedClass = cn(
    'rounded-[30px] p-6 relative overflow-hidden',
    interactive && 'cursor-pointer transform-gpu',
    toneStyles[tone],
    className
  )

  if (!interactive) {
    return (
      <div className={sharedClass} onClick={onClick} {...props}>
        {children}
      </div>
    )
  }

  return (
    <motion.div
      whileTap={{ scale: 0.975 }}
      transition={SPRINGS.snappy}
      onClick={(e) => {
        haptics.tick()
        onClick?.(e)
      }}
      className={sharedClass}
      {...(props as HTMLMotionProps<'div'>)}
    >
      {children}
    </motion.div>
  )
}

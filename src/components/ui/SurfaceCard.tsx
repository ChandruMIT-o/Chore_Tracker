import { motion, type HTMLMotionProps } from 'motion/react'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'

interface SurfaceCardProps extends HTMLMotionProps<'div'> {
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
    glass: 'glass-card border border-white/90 text-[#111116]',
    ink: 'bg-[#14141B] border border-white/10 text-white shadow-xl shadow-black/15',
    tinted: cn('border border-white/70 text-[#111116]', tintClassName ?? 'bg-[#E9E7FD]'),
  }

  return (
    <motion.div
      whileTap={interactive ? { scale: 0.975 } : undefined}
      transition={SPRINGS.snappy}
      onClick={(e) => {
        if (interactive) haptics.tick()
        onClick?.(e)
      }}
      className={cn(
        'rounded-[32px] p-6 relative overflow-hidden transform-gpu',
        interactive && 'cursor-pointer',
        toneStyles[tone],
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  )
}

import { FLATMATES } from '../../data/initialChores'
import { cn } from '../../lib/cn'
import type { FlatmateId } from '../../types/chores'

interface FlatmateAvatarProps {
  id: FlatmateId
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CLASSES = {
  xs: 'h-6 w-6 rounded-full',
  sm: 'h-9 w-9 rounded-2xl',
  md: 'h-10 w-10 rounded-2xl',
  lg: 'h-16 w-16 rounded-[22px]',
} as const

export function FlatmateAvatar({
  id,
  size = 'md',
  className,
}: FlatmateAvatarProps) {
  const mate = FLATMATES[id]

  return (
    <img
      src={mate.avatarUrl}
      alt={mate.name}
      loading="eager"
      decoding="async"
      style={{ borderColor: mate.dotHex }}
      className={cn(
        'shrink-0 object-cover border-2 bg-[#ECEBFF]',
        SIZE_CLASSES[size],
        className
      )}
    />
  )
}

import { FLATMATES } from '../../data/initialChores'
import { cn } from '../../lib/cn'
import type { FlatmateId } from '../../types/chores'

interface FlatmateAvatarProps {
  id: FlatmateId
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CLASSES = {
  xs: 'h-7 w-7 rounded-full',
  sm: 'h-11 w-11 rounded-2xl',
  md: 'h-12 w-12 rounded-2xl',
  lg: 'h-[74px] w-[74px] rounded-[24px]',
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
      className={cn(
        'shrink-0 object-cover',
        SIZE_CLASSES[size],
        className
      )}
    />
  )
}

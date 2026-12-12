import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface SmoothCollapseProps {
  open: boolean
  children: ReactNode
  className?: string
}

/**
 * Pure CSS Grid height transition with layout containment (zero JS layout
 * measurement per frame), keeping mobile task card expansion locked at 60fps.
 */
export function SmoothCollapse({ open, children, className }: SmoothCollapseProps) {
  return (
    <div
      aria-hidden={!open}
      style={{ contain: 'layout style' }}
      className={cn(
        'grid transition-[grid-template-rows,opacity] duration-150 ease-out',
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none',
        className
      )}
    >
      <div className="overflow-hidden min-h-0">{children}</div>
    </div>
  )
}

import type { Transition } from 'motion/react'

export const SPRINGS = {
  /** Razor-snappy GPU pill & dock glide */
  liquid: {
    type: 'spring',
    stiffness: 780,
    damping: 46,
    mass: 0.45,
  } satisfies Transition,

  /** Instant tactile tap response */
  snappy: {
    type: 'spring',
    stiffness: 860,
    damping: 40,
    mass: 0.38,
  } satisfies Transition,

  /** Crisp collapse / expand transition */
  collapse: {
    duration: 0.12,
    ease: [0.2, 0, 0, 1] as [number, number, number, number],
  } satisfies Transition,
}

export type AuraTone = 'iris' | 'orchid' | 'apricot' | 'mint'

export const AURA_PALETTES: Record<
  AuraTone,
  {
    label: string
    orbPrimary: string
    orbSecondary: string
    accentHex: string
    pillBg: string
    pillText: string
  }
> = {
  iris: {
    label: 'Soft Indigo',
    orbPrimary: 'rgba(88, 86, 214, 0.18)',
    orbSecondary: 'rgba(139, 168, 255, 0.22)',
    accentHex: '#5856D6',
    pillBg: 'bg-[#5856D6]',
    pillText: 'text-white',
  },
  orchid: {
    label: 'Plum Rose',
    orbPrimary: 'rgba(168, 85, 247, 0.18)',
    orbSecondary: 'rgba(244, 168, 212, 0.22)',
    accentHex: '#A855F7',
    pillBg: 'bg-[#A855F7]',
    pillText: 'text-white',
  },
  apricot: {
    label: 'Warm Terracotta',
    orbPrimary: 'rgba(234, 122, 56, 0.18)',
    orbSecondary: 'rgba(251, 200, 132, 0.24)',
    accentHex: '#EA7A38',
    pillBg: 'bg-[#EA7A38]',
    pillText: 'text-white',
  },
  mint: {
    label: 'Fresh Sage',
    orbPrimary: 'rgba(132, 204, 22, 0.18)',
    orbSecondary: 'rgba(94, 230, 185, 0.18)',
    accentHex: '#65A30D',
    pillBg: 'bg-[#A8E86C]',
    pillText: 'text-[#171821]',
  },
}

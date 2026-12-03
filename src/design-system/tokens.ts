import type { Transition } from 'motion/react'

export const SPRINGS = {
  /** Razor-snappy GPU pill & dock glide */
  liquid: {
    type: 'spring',
    stiffness: 720,
    damping: 42,
    mass: 0.5,
  } satisfies Transition,

  /** Instant tactile tap response */
  snappy: {
    type: 'spring',
    stiffness: 800,
    damping: 38,
    mass: 0.42,
  } satisfies Transition,

  /** Crisp collapse / expand transition */
  collapse: {
    duration: 0.13,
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
    label: 'Electric Iris',
    orbPrimary: 'rgba(94, 92, 230, 0.30)',
    orbSecondary: 'rgba(153, 178, 255, 0.35)',
    accentHex: '#5E5CE6',
    pillBg: 'bg-[#5E5CE6]',
    pillText: 'text-white',
  },
  orchid: {
    label: 'Kinetic Orchid',
    orbPrimary: 'rgba(223, 136, 255, 0.34)',
    orbSecondary: 'rgba(147, 130, 255, 0.28)',
    accentHex: '#C855F7',
    pillBg: 'bg-[#DF88FF]',
    pillText: 'text-[#111116]',
  },
  apricot: {
    label: 'Solar Apricot',
    orbPrimary: 'rgba(255, 138, 61, 0.32)',
    orbSecondary: 'rgba(255, 200, 118, 0.34)',
    accentHex: '#FF7A21',
    pillBg: 'bg-[#FF8A3D]',
    pillText: 'text-white',
  },
  mint: {
    label: 'Cyber Lime',
    orbPrimary: 'rgba(164, 236, 66, 0.32)',
    orbSecondary: 'rgba(94, 230, 185, 0.26)',
    accentHex: '#84CC16',
    pillBg: 'bg-[#B8F34E]',
    pillText: 'text-[#111116]',
  },
}

import { AURA_PALETTES, type AuraTone } from '../../design-system/tokens'

/**
 * Pure radial-gradient atmosphere — zero CSS blur() filter overhead on mobile GPUs,
 * with smooth CSS color transitions when switching aura tones.
 */
export function AmbientAura({ tone }: { tone: AuraTone }) {
  const palette = AURA_PALETTES[tone]

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 h-[400px] overflow-hidden select-none transform-gpu"
    >
      <div
        style={{
          background: `radial-gradient(circle at 18% 12%, ${palette.orbPrimary} 0%, transparent 62%), radial-gradient(circle at 86% 18%, ${palette.orbSecondary} 0%, transparent 58%)`,
        }}
        className="h-full w-full transition-all duration-500"
      />
    </div>
  )
}

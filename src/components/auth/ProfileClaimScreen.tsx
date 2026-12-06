import { Check, Lock, ShieldCheck, Sparkles } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { ALL_THREE, FLATMATES } from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { ClaimedProfilesMap, FlatmateId } from '../../types/chores'
import { AmbientAura } from '../shell/AmbientAura'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'

interface ProfileClaimScreenProps {
  claimedProfiles: ClaimedProfilesMap
  authUid: string | null
  onClaim: (id: FlatmateId) => Promise<{ ok: boolean; error?: string }>
}

export function ProfileClaimScreen({
  claimedProfiles,
  authUid,
  onClaim,
}: ProfileClaimScreenProps) {
  const [selected, setSelected] = useState<FlatmateId | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleConfirm = async () => {
    if (!selected || submitting) return
    setSubmitting(true)
    setError(null)
    haptics.pop()
    const res = await onClaim(selected)
    if (!res.ok) {
      setError(res.error ?? 'Could not claim this profile.')
      setSelected(null)
    }
    setSubmitting(false)
  }

  return (
    <div className="min-h-dvh w-full bg-[#E8E6F2] sm:py-6 flex justify-center">
      <div className="relative flex min-h-dvh sm:min-h-[820px] w-full max-w-md flex-col justify-between bg-[#F5F4FA] sm:rounded-[44px] sm:shadow-[0_32px_80px_-20px_rgba(17,17,22,0.25)] sm:border sm:border-white/80 overflow-hidden px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <AmbientAura tone={selected ? FLATMATES[selected].auraTone : 'iris'} />

        <div className="relative z-10 space-y-6">
          {/* Header */}
          <div className="space-y-2.5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-white shadow-md shadow-black/5 border border-white">
              <img src="/logo.svg" alt="FlatSync" className="h-8 w-8 object-contain" />
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14141B] px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#B8F34E]">
              <Sparkles className="h-3.5 w-3.5" />
              One-Time Setup
            </span>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#111116]">
              Who&apos;s on this phone?
            </h1>
            <p className="mx-auto max-w-[270px] text-xs font-semibold leading-relaxed text-[#646373]">
              Pick your profile once to lock it to this device. Others won&apos;t be able to
              claim your slot.
            </p>
          </div>

          {/* 3 Flatmate Profile Cards */}
          <div className="space-y-3">
            {ALL_THREE.map((id) => {
              const mate = FLATMATES[id]
              const claim = claimedProfiles[id]
              const claimedByOther = Boolean(claim && (!authUid || claim.uid !== authUid))
              const isSelected = selected === id && !claimedByOther

              return (
                <motion.button
                  key={id}
                  type="button"
                  disabled={claimedByOther || submitting}
                  whileTap={!claimedByOther ? { scale: 0.97 } : undefined}
                  transition={SPRINGS.snappy}
                  onClick={() => {
                    if (claimedByOther) return
                    haptics.tick()
                    setError(null)
                    setSelected(id)
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-4 rounded-[28px] p-4 text-left transition-all border',
                    claimedByOther
                      ? 'bg-white/55 border-white/70 opacity-55 cursor-not-allowed'
                      : isSelected
                        ? 'bg-[#14141B] text-white border-[#14141B] shadow-xl shadow-black/15'
                        : 'glass-card border-white/95 text-[#111116]'
                  )}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <FlatmateAvatar
                      id={id}
                      size="lg"
                      className={cn(claimedByOther && 'grayscale')}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-xl font-extrabold tracking-tight">
                          {mate.name}
                        </span>
                        {mate.isAdmin && (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold',
                              isSelected
                                ? 'bg-white/15 text-[#B8F34E]'
                                : 'bg-[#ECEBFF] text-[#4946D6]'
                            )}
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Admin
                          </span>
                        )}
                      </div>
                      <p
                        className={cn(
                          'mt-0.5 text-xs font-semibold',
                          isSelected ? 'text-white/60' : 'text-[#646373]'
                        )}
                      >
                        {claimedByOther
                          ? 'Already claimed on another phone'
                          : isSelected
                            ? 'Selected — tap below to lock in'
                            : 'Available'}
                      </p>
                    </div>
                  </div>

                  {claimedByOther ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#14141B]/10 px-3 py-1.5 text-[11px] font-extrabold text-[#646373]">
                      <Lock className="h-3 w-3" />
                      Locked
                    </span>
                  ) : isSelected ? (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#B8F34E] text-[#111116]">
                      <Check className="h-5 w-5 stroke-[2.8]" />
                    </span>
                  ) : (
                    <span className="h-6 w-6 shrink-0 rounded-full border-2 border-[#111116]/15" />
                  )}
                </motion.button>
              )
            })}
          </div>

          {error && (
            <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-center text-xs font-bold text-[#B91C1C]">
              {error}
            </div>
          )}
        </div>

        {/* Bottom Confirm Button */}
        <div className="relative z-10 pt-6">
          <motion.button
            type="button"
            disabled={!selected || submitting}
            whileTap={selected ? { scale: 0.96 } : undefined}
            transition={SPRINGS.snappy}
            onClick={handleConfirm}
            className={cn(
              'w-full rounded-full py-4 text-base font-extrabold shadow-lg transition-colors',
              selected && !submitting
                ? 'bg-[#14141B] text-white'
                : 'bg-[#14141B]/15 text-[#111116]/35 cursor-not-allowed'
            )}
          >
            {submitting
              ? 'Locking in…'
              : selected
                ? `Continue as ${FLATMATES[selected].name}`
                : 'Select your profile'}
          </motion.button>
        </div>
      </div>
    </div>
  )
}

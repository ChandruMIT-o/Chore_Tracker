import {
  ArrowLeft,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  LifeBuoy,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState, type FormEvent } from 'react'
import { ALL_THREE, FLATMATES } from '../../data/initialChores'
import { SPRINGS } from '../../design-system/tokens'
import {
  createFlatmatePassword,
  fetchFlatSyncAuthStatus,
  resetFlatmatePassword,
  signInFlatmate,
  type FlatSyncAccountsMap,
} from '../../lib/auth'
import { cn } from '../../lib/cn'
import { haptics } from '../../lib/haptics'
import type { FlatmateId } from '../../types/chores'
import { AmbientAura } from '../shell/AmbientAura'
import { FlatmateAvatar } from '../ui/FlatmateAvatar'

type AuthMode = 'pick' | 'login' | 'create' | 'forgot'

export function AuthScreen() {
  const [accounts, setAccounts] = useState<FlatSyncAccountsMap | null>(null)
  const [loadingStatus, setLoadingStatus] = useState(true)

  const [selected, setSelected] = useState<FlatmateId | null>(null)
  const [mode, setMode] = useState<AuthMode>('pick')

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [recoveryWord, setRecoveryWord] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void fetchFlatSyncAuthStatus().then((res) => {
      if (!active) return
      setAccounts(res)
      setLoadingStatus(false)
    })
    return () => {
      active = false
    }
  }, [])

  const resetForm = () => {
    setPassword('')
    setConfirmPassword('')
    setRecoveryWord('')
    setShowPassword(false)
    setError(null)
  }

  const handleSelectMate = (id: FlatmateId) => {
    haptics.tick()
    resetForm()
    setSelected(id)
    const status = accounts?.[id]
    setMode(status?.hasPassword ? 'login' : 'create')
  }

  const handleBackToPick = () => {
    haptics.tick()
    resetForm()
    setSelected(null)
    setMode('pick')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!selected || submitting) return

    setError(null)

    if (mode === 'create') {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.')
        return
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.')
        return
      }
      setSubmitting(true)
      haptics.pop()
      const res = await createFlatmatePassword(selected, password, recoveryWord)
      if (!res.ok) {
        setError(res.error ?? 'Could not create password.')
        // If account actually already exists, smoothly offer login
        if (res.error?.toLowerCase().includes('already exists')) {
          setAccounts((prev) =>
            prev
              ? { ...prev, [selected]: { ...prev[selected], hasPassword: true } }
              : prev
          )
          setMode('login')
          setPassword('')
          setConfirmPassword('')
        }
      }
      setSubmitting(false)
      return
    }

    if (mode === 'login') {
      if (!password) {
        setError('Enter your password.')
        return
      }
      setSubmitting(true)
      haptics.pop()
      const res = await signInFlatmate(selected, password)
      if (!res.ok) {
        setError(res.error ?? 'Could not log in.')
      }
      setSubmitting(false)
      return
    }

    if (mode === 'forgot') {
      if (recoveryWord.trim().length < 2) {
        setError('Enter your recovery word.')
        return
      }
      if (password.length < 6) {
        setError('New password must be at least 6 characters.')
        return
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.')
        return
      }
      setSubmitting(true)
      haptics.pop()
      const res = await resetFlatmatePassword(selected, recoveryWord, password)
      if (!res.ok) {
        setError(res.error ?? 'Could not reset password.')
      }
      setSubmitting(false)
    }
  }

  const selectedMate = selected ? FLATMATES[selected] : null
  const selectedStatus = selected ? accounts?.[selected] : null

  return (
    <div className="min-h-dvh w-full bg-[#E8E6F2] sm:py-6 flex justify-center">
      <div className="relative flex min-h-dvh sm:min-h-[820px] w-full max-w-md flex-col justify-between bg-[#F5F4FA] sm:rounded-[44px] sm:shadow-[0_32px_80px_-20px_rgba(17,17,22,0.25)] sm:border sm:border-white/80 overflow-hidden px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <AmbientAura tone={selectedMate ? selectedMate.auraTone : 'iris'} />

        <div className="relative z-10 flex-1 flex flex-col">
          <AnimatePresence mode="wait" initial={false}>
            {mode === 'pick' ? (
              <motion.div
                key="pick"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.14 }}
                className="space-y-6"
              >
                {/* Header */}
                <div className="space-y-2.5 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-white shadow-md shadow-black/5 border border-white">
                    <img
                      src="/logo.svg"
                      alt="FlatSync"
                      className="h-8 w-8 object-contain"
                    />
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14141B] px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#B8F34E]">
                    <Lock className="h-3.5 w-3.5" />
                    FlatSync Login
                  </span>
                  <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#111116]">
                    Who&apos;s logging in?
                  </h1>
                  <p className="mx-auto max-w-[270px] text-xs font-semibold leading-relaxed text-[#646373]">
                    Tap your name to sign in with your password, or create one if
                    it&apos;s your first time.
                  </p>
                </div>

                {/* 3 Flatmate Username Cards */}
                <div className="space-y-3">
                  {ALL_THREE.map((id) => {
                    const mate = FLATMATES[id]
                    const status = accounts?.[id]
                    const hasPassword = status?.hasPassword ?? false

                    return (
                      <motion.button
                        key={id}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={SPRINGS.snappy}
                        onClick={() => handleSelectMate(id)}
                        className="glass-card flex w-full items-center justify-between gap-4 rounded-[28px] border border-white/95 p-4 text-left text-[#111116] transition-all active:bg-[#14141B] active:text-white"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <FlatmateAvatar id={id} size="lg" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-display text-xl font-extrabold tracking-tight">
                                {mate.name}
                              </span>
                              {mate.isAdmin && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECEBFF] px-2 py-0.5 text-[10px] font-extrabold text-[#4946D6]">
                                  <ShieldCheck className="h-3 w-3" />
                                  Admin
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs font-semibold text-[#646373]">
                              {loadingStatus
                                ? 'Checking account…'
                                : hasPassword
                                  ? 'Password set — tap to sign in'
                                  : 'First time — tap to create password'}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {!loadingStatus && (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold',
                                hasPassword
                                  ? 'bg-[#14141B] text-white'
                                  : 'bg-[#B8F34E] text-[#111116]'
                              )}
                            >
                              {hasPassword ? (
                                <>
                                  <KeyRound className="h-3 w-3" />
                                  Sign In
                                </>
                              ) : (
                                <>
                                  <Sparkles className="h-3 w-3" />
                                  Set Up
                                </>
                              )}
                            </span>
                          )}
                          <ChevronRight className="h-4 w-4 text-[#646373]" />
                        </div>
                      </motion.button>
                    )
                  })}
                </div>
              </motion.div>
            ) : (
              <motion.form
                key={`${mode}-${selected}`}
                onSubmit={handleSubmit}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 18 }}
                transition={{ duration: 0.14 }}
                className="flex flex-1 flex-col justify-between"
              >
                <div className="space-y-5">
                  {/* Top Back Row */}
                  <button
                    type="button"
                    onClick={
                      mode === 'forgot'
                        ? () => {
                            haptics.tick()
                            resetForm()
                            setMode('login')
                          }
                        : handleBackToPick
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-xs font-extrabold text-[#111116] border border-white shadow-xs active:scale-95"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>{mode === 'forgot' ? 'Back to Sign In' : 'Switch User'}</span>
                  </button>

                  {/* Selected Flatmate Identity */}
                  {selected && selectedMate && (
                    <div className="flex items-center gap-3.5 rounded-[28px] bg-[#14141B] p-4 text-white shadow-xl shadow-black/10">
                      <FlatmateAvatar id={selected} size="lg" />
                      <div className="min-w-0">
                        <span className="inline-block rounded-full bg-white/12 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#B8F34E]">
                          {mode === 'create'
                            ? 'Create Password'
                            : mode === 'forgot'
                              ? 'Reset Password'
                              : 'Welcome Back'}
                        </span>
                        <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight">
                          {selectedMate.name}
                        </h2>
                      </div>
                    </div>
                  )}

                  {/* Form Fields */}
                  <div className="space-y-3 rounded-[28px] glass-card border border-white/95 p-4">
                    {mode === 'forgot' && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="auth-recovery-reset"
                          className="block px-1 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]"
                        >
                          Recovery Word
                        </label>
                        <input
                          id="auth-recovery-reset"
                          type="text"
                          autoComplete="off"
                          autoFocus
                          placeholder="Enter the recovery word you set"
                          value={recoveryWord}
                          onChange={(e) => setRecoveryWord(e.target.value)}
                          className="w-full rounded-2xl bg-[#F5F4FA] px-4 py-3 text-sm font-bold text-[#111116] placeholder:text-[#646373]/60 focus:outline-none focus:ring-2 focus:ring-[#5E5CE6]/40"
                        />
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-password"
                        className="block px-1 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]"
                      >
                        {mode === 'forgot' ? 'New Password' : 'Password'}
                      </label>
                      <div className="relative">
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={
                            mode === 'login' ? 'current-password' : 'new-password'
                          }
                          autoFocus={mode !== 'forgot'}
                          placeholder={
                            mode === 'login'
                              ? 'Enter your password'
                              : 'At least 6 characters'
                          }
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full rounded-2xl bg-[#F5F4FA] py-3 pl-4 pr-11 text-sm font-bold text-[#111116] placeholder:text-[#646373]/60 focus:outline-none focus:ring-2 focus:ring-[#5E5CE6]/40"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full text-[#646373] active:bg-black/5"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {(mode === 'create' || mode === 'forgot') && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="auth-confirm-password"
                          className="block px-1 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]"
                        >
                          Confirm Password
                        </label>
                        <input
                          id="auth-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder="Re-enter password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full rounded-2xl bg-[#F5F4FA] px-4 py-3 text-sm font-bold text-[#111116] placeholder:text-[#646373]/60 focus:outline-none focus:ring-2 focus:ring-[#5E5CE6]/40"
                        />
                      </div>
                    )}

                    {mode === 'create' && (
                      <div className="space-y-1.5 pt-1">
                        <label
                          htmlFor="auth-recovery-create"
                          className="flex items-center justify-between px-1 text-[11px] font-extrabold uppercase tracking-wider text-[#646373]"
                        >
                          <span>Recovery Word</span>
                          <span className="normal-case font-semibold text-[#5E5CE6]">
                            For Forgot Password
                          </span>
                        </label>
                        <input
                          id="auth-recovery-create"
                          type="text"
                          autoComplete="off"
                          maxLength={40}
                          placeholder="e.g. flat number, pet name, favorite dish"
                          value={recoveryWord}
                          onChange={(e) => setRecoveryWord(e.target.value)}
                          className="w-full rounded-2xl bg-[#F5F4FA] px-4 py-3 text-sm font-bold text-[#111116] placeholder:text-[#646373]/60 focus:outline-none focus:ring-2 focus:ring-[#5E5CE6]/40"
                        />
                      </div>
                    )}

                    {mode === 'login' && (
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tick()
                            resetForm()
                            setMode('forgot')
                          }}
                          className="text-xs font-extrabold text-[#5E5CE6] active:opacity-70"
                        >
                          Forgot password?
                        </button>
                        {!selectedStatus?.hasPassword && (
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tick()
                              resetForm()
                              setMode('create')
                            }}
                            className="text-xs font-bold text-[#646373]"
                          >
                            Create password instead
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {mode === 'forgot' && (
                    <div className="flex items-start gap-2.5 rounded-2xl bg-[#ECEBFF]/80 px-3.5 py-3 text-[11px] font-semibold leading-relaxed text-[#3B389E]">
                      <LifeBuoy className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5CE6]" />
                      <div>
                        {selectedStatus && !selectedStatus.hasRecovery ? (
                          <span>
                            No recovery word is saved for {selectedMate?.name}.{' '}
                            {selected === 'chandru'
                              ? 'Reset your password in Firebase Console → Authentication.'
                              : 'Ask Chandru to tap Reset Password in Settings → Flatmate Accounts.'}
                          </span>
                        ) : (
                          <span>
                            Forgot your recovery word too?{' '}
                            {selected === 'chandru'
                              ? 'You can reset it from Firebase Console → Authentication.'
                              : 'Ask Chandru to reset your account in Settings → Flatmate Accounts.'}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-center text-xs font-bold text-[#B91C1C]">
                      {error}
                    </div>
                  )}
                </div>

                {/* Submit CTA */}
                <div className="pt-6">
                  <motion.button
                    type="submit"
                    disabled={submitting}
                    whileTap={!submitting ? { scale: 0.96 } : undefined}
                    transition={SPRINGS.snappy}
                    className="w-full rounded-full bg-[#14141B] py-4 text-base font-extrabold text-white shadow-lg disabled:opacity-50"
                  >
                    {submitting
                      ? mode === 'create'
                        ? 'Creating account…'
                        : mode === 'forgot'
                          ? 'Resetting password…'
                          : 'Signing in…'
                      : mode === 'create'
                        ? `Create Password & Enter`
                        : mode === 'forgot'
                          ? 'Reset Password & Sign In'
                          : `Log In as ${selectedMate?.name ?? ''}`}
                  </motion.button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

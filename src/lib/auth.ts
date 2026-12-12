import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth'
import { httpsCallable } from 'firebase/functions'
import type { FlatmateId } from '../types/chores'
import { auth, flatmateToEmail, functions } from './firebase'

export interface FlatmateAccountStatus {
  hasPassword: boolean
  hasRecovery: boolean
}

export type FlatSyncAccountsMap = Record<FlatmateId, FlatmateAccountStatus>

const authStatusCallable = httpsCallable<
  Record<string, never>,
  { accounts: FlatSyncAccountsMap }
>(functions, 'flatsyncAuthStatus')

const saveRecoveryCallable = httpsCallable<
  { recoveryWord: string },
  { ok: boolean }
>(functions, 'flatsyncSaveRecovery')

const resetPasswordCallable = httpsCallable<
  { flatmateId: FlatmateId; recoveryWord: string; newPassword: string },
  { ok: boolean }
>(functions, 'flatsyncResetPassword')

const adminResetCallable = httpsCallable<
  { targetId: FlatmateId },
  { ok: boolean }
>(functions, 'flatsyncAdminResetAccount')

function friendlyAuthError(err: unknown, fallback: string): string {
  const code = (err as { code?: string })?.code ?? ''
  const message = (err as { message?: string })?.message ?? ''

  if (
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'Incorrect password. Try again or tap Forgot password.'
  }
  if (code === 'auth/user-not-found') {
    return 'No password created yet for this user.'
  }
  if (code === 'auth/email-already-in-use') {
    return 'Password already exists for this user. Please log in instead.'
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters.'
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Wait a minute and try again.'
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error. Check your connection and try again.'
  }
  if (code.startsWith('functions/') && message) {
    return message
  }
  return fallback
}

export async function fetchFlatSyncAuthStatus(): Promise<FlatSyncAccountsMap | null> {
  try {
    const res = await authStatusCallable({})
    return res.data?.accounts ?? null
  } catch (err) {
    console.warn('[FlatSync] Could not fetch auth status:', err)
    return null
  }
}

export async function createFlatmatePassword(
  id: FlatmateId,
  password: string,
  recoveryWord?: string
): Promise<{ ok: boolean; error?: string }> {
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' }
  }
  try {
    await createUserWithEmailAndPassword(auth, flatmateToEmail(id), password)
    const cleanRecovery = recoveryWord?.trim()
    if (cleanRecovery && cleanRecovery.length >= 2) {
      try {
        await saveRecoveryCallable({ recoveryWord: cleanRecovery })
      } catch (recErr) {
        console.warn('[FlatSync] Recovery word save skipped:', recErr)
      }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: friendlyAuthError(err, 'Could not create password.') }
  }
}

export async function signInFlatmate(
  id: FlatmateId,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  if (!password) {
    return { ok: false, error: 'Enter your password.' }
  }
  try {
    await signInWithEmailAndPassword(auth, flatmateToEmail(id), password)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: friendlyAuthError(err, 'Could not log in.') }
  }
}

export async function resetFlatmatePassword(
  id: FlatmateId,
  recoveryWord: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  if (recoveryWord.trim().length < 2) {
    return { ok: false, error: 'Enter your recovery word.' }
  }
  if (newPassword.length < 6) {
    return { ok: false, error: 'New password must be at least 6 characters.' }
  }
  try {
    await resetPasswordCallable({
      flatmateId: id,
      recoveryWord: recoveryWord.trim(),
      newPassword,
    })
    // Sign in automatically with the newly reset password
    await signInWithEmailAndPassword(auth, flatmateToEmail(id), newPassword)
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: friendlyAuthError(err, 'Could not reset password.'),
    }
  }
}

export async function changeFlatmatePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser
  if (!user || !user.email) {
    return { ok: false, error: 'You are not signed in.' }
  }
  if (newPassword.length < 6) {
    return { ok: false, error: 'New password must be at least 6 characters.' }
  }
  try {
    const cred = EmailAuthProvider.credential(user.email, currentPassword)
    await reauthenticateWithCredential(user, cred)
    await updatePassword(user, newPassword)
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: friendlyAuthError(err, 'Could not update password.'),
    }
  }
}

export async function saveFlatmateRecoveryWord(
  recoveryWord: string
): Promise<{ ok: boolean; error?: string }> {
  if (recoveryWord.trim().length < 2) {
    return { ok: false, error: 'Recovery word must be at least 2 characters.' }
  }
  try {
    await saveRecoveryCallable({ recoveryWord: recoveryWord.trim() })
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: friendlyAuthError(err, 'Could not save recovery word.'),
    }
  }
}

export async function adminResetFlatmateAccount(
  targetId: FlatmateId
): Promise<{ ok: boolean; error?: string }> {
  try {
    await adminResetCallable({ targetId })
    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: friendlyAuthError(err, 'Could not reset account.'),
    }
  }
}

export async function signOutFlatmate(): Promise<void> {
  await signOut(auth)
}

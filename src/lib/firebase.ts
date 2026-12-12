import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth, type User } from 'firebase/auth'
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'
import { getFunctions } from 'firebase/functions'
import type { FlatmateId } from '../types/chores'

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyA4VNt4lv12rpBdSbimakp2CfcfQ3T4G7I',
  authDomain: 'crypto-quest-01.firebaseapp.com',
  projectId: 'crypto-quest-01',
  storageBucket: 'crypto-quest-01.firebasestorage.app',
  messagingSenderId: '17430405498',
  appId: '1:17430405498:web:43c8b3d6e716d5af43b6c3',
} as const

export const FIREBASE_REGION = 'asia-south1'
export const FIRESTORE_DATABASE_ID = 'flatsync'
export const FLATMATE_EMAIL_DOMAIN = 'flatsync.local'

const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG)

export const auth = getAuth(app)

let dbInstance: Firestore
try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    FIRESTORE_DATABASE_ID
  )
} catch {
  dbInstance = getFirestore(app, FIRESTORE_DATABASE_ID)
}

export const db = dbInstance
export const functions = getFunctions(app, FIREBASE_REGION)
export { app as firebaseApp }

export function flatmateToEmail(id: FlatmateId): string {
  return `${id}@${FLATMATE_EMAIL_DOMAIN}`
}

export function emailToFlatmate(email: string | null | undefined): FlatmateId | null {
  if (!email) return null
  const lower = email.toLowerCase()
  if (lower === `chandru@${FLATMATE_EMAIL_DOMAIN}`) return 'chandru'
  if (lower === `somil@${FLATMATE_EMAIL_DOMAIN}`) return 'somil'
  if (lower === `mandar@${FLATMATE_EMAIL_DOMAIN}`) return 'mandar'
  return null
}

/**
 * Returns the currently signed-in FlatSync user (after Firebase Auth restores session).
 */
export async function ensureSignedIn(): Promise<User | null> {
  await auth.authStateReady()
  const user = auth.currentUser
  if (!user || !emailToFlatmate(user.email)) return null
  return user
}

import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth, signInAnonymously, type User } from 'firebase/auth'
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'
import { getFunctions } from 'firebase/functions'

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

let authPromise: Promise<User | null> | null = null

/**
 * Silently signs in anonymously so Firestore security rules can enforce
 * `request.auth != null` with zero login friction for the 3 flatmates.
 */
export function ensureSignedIn(): Promise<User | null> {
  if (auth.currentUser) return Promise.resolve(auth.currentUser)
  if (!authPromise) {
    authPromise = signInAnonymously(auth)
      .then((cred) => cred.user)
      .catch((err) => {
        console.warn('[FlatSync] Anonymous sign-in unavailable:', err?.code ?? err)
        authPromise = null
        return null
      })
  }
  return authPromise
}

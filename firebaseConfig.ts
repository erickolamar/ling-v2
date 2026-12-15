import Constants from 'expo-constants';
import { getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

type FirebaseExtraConfig = {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
};

const firebaseExtraConfig = (Constants.expoConfig?.extra?.firebase ?? {}) as FirebaseExtraConfig;

function resolveFirebaseValue(envValue: string | undefined, extraValue: string | undefined) {
  return envValue ?? extraValue ?? '';
}

const firebaseConfig = {
  apiKey: resolveFirebaseValue(
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    firebaseExtraConfig.apiKey
  ),
  authDomain: resolveFirebaseValue(
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    firebaseExtraConfig.authDomain
  ),
  projectId: resolveFirebaseValue(
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    firebaseExtraConfig.projectId
  ),
  storageBucket: resolveFirebaseValue(
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    firebaseExtraConfig.storageBucket
  ),
  messagingSenderId: resolveFirebaseValue(
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    firebaseExtraConfig.messagingSenderId
  ),
  appId: resolveFirebaseValue(
    process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    firebaseExtraConfig.appId
  ),
};

const firebaseConfigEntries = [
  ['EXPO_PUBLIC_FIREBASE_API_KEY', firebaseConfig.apiKey],
  ['EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN', firebaseConfig.authDomain],
  ['EXPO_PUBLIC_FIREBASE_PROJECT_ID', firebaseConfig.projectId],
  ['EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET', firebaseConfig.storageBucket],
  ['EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', firebaseConfig.messagingSenderId],
  ['EXPO_PUBLIC_FIREBASE_APP_ID', firebaseConfig.appId],
] as const;

export const isFirebaseConfigured = firebaseConfigEntries.every(([, value]) => value && !value.includes('your-'));

export const missingFirebaseEnvVars = firebaseConfigEntries
  .filter(([, value]) => !value || value.includes('your-'))
  .map(([name]) => name);

const firebaseApp = isFirebaseConfigured ? getApps()[0] ?? initializeApp(firebaseConfig) : null;

export const db = firebaseApp ? getFirestore(firebaseApp) : null;
export const auth = firebaseApp ? getAuth(firebaseApp) : null;
export const storage = firebaseApp ? getStorage(firebaseApp) : null;

export function requireDb() {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }

  return db;
}

export function requireAuth() {
  if (!auth) {
    throw new Error('Firebase Auth is not configured.');
  }

  return auth;
}

export function requireStorage() {
  if (!storage) {
    throw new Error('Firebase Storage is not configured.');
  }

  return storage;
}

export function getFirebaseConfigurationErrorMessage() {
  if (missingFirebaseEnvVars.length === 0) {
    return null;
  }

  return `Firebase n'est pas configure pour ce build. Variables manquantes: ${missingFirebaseEnvVars.join(', ')}.`;
}

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getAuth, type Auth } from 'firebase/auth';

export interface FirebaseEnvConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;

export function getFirebaseEnvConfig(): FirebaseEnvConfig {
  const meta = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  return {
    apiKey: meta.VITE_FIREBASE_API_KEY,
    authDomain: meta.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: meta.VITE_FIREBASE_PROJECT_ID,
    storageBucket: meta.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: meta.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: meta.VITE_FIREBASE_APP_ID,
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseEnvConfig();
  return Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
}

export function getFirebaseServices(): {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
} | null {
  if (!isFirebaseConfigured()) return null;
  if (cachedApp && cachedDb && cachedAuth) {
    return { app: cachedApp, db: cachedDb, auth: cachedAuth };
  }
  const cfg = getFirebaseEnvConfig();
  cachedApp = getApps().length ? getApps()[0] : initializeApp(cfg);
  cachedDb = getFirestore(cachedApp);
  cachedAuth = getAuth(cachedApp);
  return { app: cachedApp, db: cachedDb, auth: cachedAuth };
}

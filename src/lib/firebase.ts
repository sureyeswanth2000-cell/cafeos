import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const env = import.meta.env;
export const usingEmulator = env.VITE_USE_FIREBASE_EMULATOR === '1';
export const configured = usingEmulator || Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID);

export const app = initializeApp(
  usingEmulator || !configured
    ? { apiKey: 'demo', projectId: 'demo-cafeos' } // "demo-" ids never reach a real project
    : {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      },
);

export const db = getFirestore(app);

if (usingEmulator) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

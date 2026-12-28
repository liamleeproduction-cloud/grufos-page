import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { getStorage, connectStorageEmulator, type FirebaseStorage } from 'firebase/storage';
import { getAuth, connectAuthEmulator, signInAnonymously, type Auth, type User } from 'firebase/auth';

const env = import.meta.env;

// The Firebase web config is public by design; access is enforced by firestore.rules and storage.rules.
const firebaseConfig = {
  apiKey: env.PUBLIC_FIREBASE_API_KEY ?? 'AIzaSyClq2PMUJ2aWS0jXwJK7VU5X0tpMup5_Yw',
  authDomain: env.PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'grufos-29e52.firebaseapp.com',
  projectId: env.PUBLIC_FIREBASE_PROJECT_ID ?? 'grufos-29e52',
  storageBucket: env.PUBLIC_FIREBASE_STORAGE_BUCKET ?? 'grufos-29e52.firebasestorage.app',
  messagingSenderId: env.PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '519086967675',
  appId: env.PUBLIC_FIREBASE_APP_ID ?? '1:519086967675:web:f7bb61a67f104d0d2d4bde',
};

const useEmulators = env.PUBLIC_FIREBASE_USE_EMULATORS === 'true';
const emulatorHost = env.PUBLIC_FIREBASE_EMULATOR_HOST ?? '127.0.0.1';

interface FirebaseServices {
  app: FirebaseApp;
  db: Firestore;
  storage: FirebaseStorage;
  auth: Auth;
}

let services: FirebaseServices | null = null;

// Initialized lazily so that importing this module during the static build never touches Firebase.
export function getFirebase(): FirebaseServices {
  if (services) return services;

  const app = getApps()[0] ?? initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const storage = getStorage(app);
  const auth = getAuth(app);

  if (useEmulators) {
    connectFirestoreEmulator(db, emulatorHost, 8080);
    connectStorageEmulator(storage, emulatorHost, 9199);
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  }

  services = { app, db, storage, auth };
  return services;
}

let signInPromise: Promise<User> | null = null;

// Writes require a Firebase Auth user. The photographer login is still a localStorage session,
// so an anonymous Firebase user is created once per browser to satisfy the security rules.
export function ensureAuth(): Promise<User> {
  const { auth } = getFirebase();
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (!signInPromise) {
    signInPromise = auth
      .authStateReady()
      .then(() => auth.currentUser ?? signInAnonymously(auth).then((cred) => cred.user))
      .catch((err) => {
        signInPromise = null;
        throw err;
      });
  }
  return signInPromise;
}

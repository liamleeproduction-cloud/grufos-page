import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { getStorage, connectStorageEmulator, type FirebaseStorage } from 'firebase/storage';
import { getAuth, connectAuthEmulator, type Auth, type User } from 'firebase/auth';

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

export const useEmulators = env.PUBLIC_FIREBASE_USE_EMULATORS === 'true';
export const emulatorHost = env.PUBLIC_FIREBASE_EMULATOR_HOST ?? '127.0.0.1';

// Public reCAPTCHA Enterprise site key registered in Firebase App Check.
const appCheckSiteKey: string = env.PUBLIC_FIREBASE_APPCHECK_SITE_KEY ?? '';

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

  if (appCheckSiteKey && !useEmulators && typeof window !== 'undefined') {
    if (import.meta.env.DEV) {
      // Generates a debug token in the browser console to register in the Firebase console.
      (self as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  }

  const db = getFirestore(app);
  const storage = getStorage(app);
  const auth = getAuth(app);

  // Fail in a reasonable time instead of retrying for minutes when Storage is unreachable.
  storage.maxUploadRetryTime = 30_000;
  storage.maxOperationRetryTime = 30_000;

  if (useEmulators) {
    connectFirestoreEmulator(db, emulatorHost, 8080);
    connectStorageEmulator(storage, emulatorHost, 9199);
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  }

  services = { app, db, storage, auth };
  return services;
}

// Writes require the signed-in photographer; the security rules check the `photographerId` claim.
export async function ensureAuth(): Promise<User> {
  const { auth } = getFirebase();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw Object.assign(new Error('Sesión no iniciada.'), { code: 'auth/sign-in-required' });
  }
  return user;
}

/** Turns Firebase setup and permission errors into a readable message. */
export function describeFirebaseError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  switch (code) {
    case 'auth/sign-in-required':
    case 'auth/user-token-expired':
      return 'tu sesión expiró. Vuelve a iniciar sesión.';
    case 'permission-denied':
      return 'Firestore rechazó la operación. Revisa que las reglas de Firestore estén desplegadas.';
    case 'storage/unauthorized':
      return 'Firebase Storage rechazó la operación. Revisa que las reglas de Storage estén desplegadas.';
    case 'storage/bucket-not-found':
    case 'storage/project-not-found':
    case 'storage/object-not-found':
      return 'Firebase Storage no está configurado en este proyecto.';
    case 'storage/retry-limit-exceeded':
    case 'unavailable':
      return 'no se pudo conectar con Firebase. Inténtalo de nuevo.';
    default:
      return err instanceof Error ? err.message : 'error desconocido';
  }
}

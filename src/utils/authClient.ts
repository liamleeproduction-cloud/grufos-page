import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { getFirebase } from './firebase';
import type { PhotographerSession } from './auth';
import { photographerIsActive, type FirebasePhotographer } from './firebase-types';
import { getCustomProfile } from './profileStorage';

const sessions = new Map<string, Promise<PhotographerSession>>();

function authError(code: string): Error {
  return Object.assign(new Error(code), { code });
}

async function buildSession(user: User, refreshToken = false): Promise<PhotographerSession> {
  if (user.isAnonymous) throw authError('auth/not-a-photographer');

  let { claims } = await user.getIdTokenResult(refreshToken);
  if (!claims.photographerId && !refreshToken) {
    ({ claims } = await user.getIdTokenResult(true));
  }
  const uniqueId = claims.photographerId;
  if (typeof uniqueId !== 'string' || !uniqueId) throw authError('auth/not-a-photographer');

  const snap = await getDoc(doc(getFirebase().db, 'photographers', uniqueId));
  const data = snap.data() as FirebasePhotographer | undefined;
  if (!data || !photographerIsActive(data)) throw authError('auth/not-a-photographer');

  const custom = getCustomProfile(uniqueId);
  return {
    uid: user.uid,
    uniqueId,
    name: data.name || custom?.name || user.displayName || uniqueId,
    email: user.email ?? '',
    // The avatar lives in Firebase; a copy in localStorage may be stale.
    image: data.image || custom?.image || user.photoURL || '',
    location: data.location || custom?.location || '',
  };
}

function sessionFor(user: User): Promise<PhotographerSession> {
  let session = sessions.get(user.uid);
  if (!session) {
    session = buildSession(user);
    session.catch(() => sessions.delete(user.uid));
    sessions.set(user.uid, session);
  }
  return session;
}

/** Calls `onChange` with the resolved photographer on every auth change. Resolves after the first one. */
export function watchSession(onChange: (session: PhotographerSession | null) => void): Promise<void> {
  const { auth } = getFirebase();
  return new Promise((resolve) => {
    let version = 0;
    onAuthStateChanged(auth, async (user) => {
      const current = ++version;
      let session: PhotographerSession | null = null;
      if (user) {
        try {
          session = await sessionFor(user);
        } catch (err) {
          console.warn('Could not load the photographer session:', err);
        }
      } else {
        sessions.clear();
      }
      if (current === version) {
        onChange(session);
        resolve();
      }
    });
  });
}

export async function signIn(email: string, password: string): Promise<PhotographerSession> {
  const { auth } = getFirebase();
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  try {
    const session = buildSession(user, true);
    sessions.set(user.uid, session);
    return await session;
  } catch (err) {
    sessions.clear();
    await signOut(auth);
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  sessions.clear();
  await signOut(getFirebase().auth);
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { auth } = getFirebase();
  auth.languageCode = 'es';
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (err) {
    // Don't reveal whether an account exists.
    if ((err as { code?: string }).code !== 'auth/user-not-found') throw err;
  }
}

export function describeAuthError(err: unknown): string {
  switch ((err as { code?: string } | null)?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos.';
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'Ingresa un correo electrónico válido.';
    case 'auth/missing-password':
      return 'Ingresa tu contraseña.';
    case 'auth/user-disabled':
      return 'Esta cuenta está deshabilitada.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'No se pudo conectar. Revisa tu conexión a internet.';
    case 'auth/not-a-photographer':
      return 'Esta cuenta no está vinculada a un perfil de fotógrafo activo.';
    case 'auth/operation-not-allowed':
      return 'El inicio de sesión con correo no está activado.';
    default:
      console.error('Authentication error:', err);
      return 'No se pudo iniciar sesión. Inténtalo de nuevo.';
  }
}

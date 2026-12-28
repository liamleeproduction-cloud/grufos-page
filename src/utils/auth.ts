export interface PhotographerUser {
  uniqueId: string;
  name: string;
  email: string;
  image: string;
  location?: string;
}

export interface PhotographerSession extends PhotographerUser {
  uid: string;
}

export const AUTH_CHANGE_EVENT = 'grufos:auth-change';

// Only a hint that Firebase should be loaded on this browser; identity always comes from Firebase Auth.
const SIGNED_IN_HINT = 'grufos_signed_in';
const LEGACY_STORAGE_KEY = 'grufos_photographer_session';

type Listener = (session: PhotographerSession | null) => void;

const listeners = new Set<Listener>();
let current: PhotographerSession | null = null;
let ready: Promise<void> | null = null;
let watching = false;

const loadClient = () => import('./authClient');

function readHint(): boolean {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    return localStorage.getItem(SIGNED_IN_HINT) === '1';
  } catch {
    return true;
  }
}

function publish(session: PhotographerSession | null) {
  current = session;
  try {
    if (session) localStorage.setItem(SIGNED_IN_HINT, '1');
    else localStorage.removeItem(SIGNED_IN_HINT);
  } catch {
    // Storage may be unavailable in private browsing.
  }
  listeners.forEach((listener) => listener(session));
  window.dispatchEvent(new CustomEvent(AUTH_CHANGE_EVENT, { detail: session }));
}

function startWatching(): Promise<void> {
  if (!ready) {
    watching = true;
    ready = loadClient()
      .then((client) => client.watchSession(publish))
      .catch((err) => {
        console.error('Error loading the Firebase session:', err);
        ready = null;
        watching = false;
        current = null;
        listeners.forEach((listener) => listener(null));
      });
  }
  return ready;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === SIGNED_IN_HINT && event.newValue && !watching) startWatching();
  });
}

export async function getCurrentPhotographer(forceCheck = false): Promise<PhotographerSession | null> {
  if (typeof window === 'undefined') return null;
  if (!watching && !readHint() && !forceCheck) return null;
  await startWatching();
  return current;
}

export function subscribeToAuthChange(callback: Listener): () => void {
  if (typeof window === 'undefined') return () => {};
  listeners.add(callback);
  getCurrentPhotographer().then((session) => {
    if (listeners.has(callback)) callback(session);
  });
  return () => {
    listeners.delete(callback);
  };
}

export async function loginPhotographer(email: string, password: string): Promise<PhotographerSession> {
  const client = await loadClient();
  try {
    const session = await client.signIn(email.trim(), password);
    await startWatching();
    publish(session);
    return session;
  } catch (err) {
    throw new Error(client.describeAuthError(err));
  }
}

export async function logoutPhotographer(): Promise<void> {
  const client = await loadClient();
  await client.signOutUser();
  publish(null);
}

export async function resetPhotographerPassword(email: string): Promise<void> {
  const client = await loadClient();
  try {
    await client.sendPasswordReset(email.trim());
  } catch (err) {
    throw new Error(client.describeAuthError(err));
  }
}

/** Refreshes the display fields of the active session after a profile edit. */
export function updatePhotographerSession(
  changes: Partial<Pick<PhotographerUser, 'name' | 'image' | 'location'>>,
): void {
  if (current) publish({ ...current, ...changes });
}

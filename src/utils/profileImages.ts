// Every avatar on the page shares one Firestore read.
let images: Promise<Map<string, string>> | null = null;
const refreshListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  // Pages restored by the back button may predate an avatar change.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    images = null;
    refreshListeners.forEach((listener) => listener());
  });
}

/** Resolves to the profile image stored in Firebase, or null when it is missing or unreachable. */
export async function loadProfileImage(photographerId: string): Promise<string | null> {
  images ??= import('./photoService')
    .then((service) => service.getProfileImages())
    .catch((err) => {
      console.error('Error loading profile images from Firebase:', err);
      return new Map<string, string>();
    });
  return (await images).get(photographerId) ?? null;
}

export function onProfileImagesStale(listener: () => void): () => void {
  refreshListeners.add(listener);
  return () => {
    refreshListeners.delete(listener);
  };
}

/** Drop the cached avatar URLs so the page reloads them after a profile photo change. */
export function invalidateProfileImages(): void {
  images = null;
  refreshListeners.forEach((listener) => listener());
}

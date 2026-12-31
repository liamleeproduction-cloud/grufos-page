import { loadProfileImage } from './profileImages';
import type { CustomPhoto } from './profileStorage';

export interface PublicGallery {
  /** Photos stored in Firebase, without the one used as profile photo. */
  photos: CustomPhoto[];
  /** Build-time photos that Firebase replaced or that must stay hidden. */
  hiddenIds: Set<string>;
}

// Storage retries for up to 30s; don't hold the gallery back that long.
const MATCH_TIMEOUT_MS = 3000;

/** Loads a photographer's gallery from Firebase, leaving out their profile photo. */
export async function loadPublicGallery(photographerId: string): Promise<PublicGallery> {
  const service = await import('./photoService');
  const [remote, deletedIds, avatar] = await Promise.all([
    service.getPhotosByPhotographer(photographerId),
    service.getDeletedPhotoIds(photographerId).catch((err) => {
      console.error('Error loading deleted photos from Firebase:', err);
      return new Set<string>();
    }),
    loadProfileImage(photographerId),
  ]);

  let profilePhotoId: string | null = null;
  if (avatar && remote.length > 0) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    profilePhotoId = await Promise.race([
      service.findProfilePhoto(photographerId, avatar, remote),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), MATCH_TIMEOUT_MS);
      }),
    ])
      .catch((err) => {
        console.error('Error matching the profile photo:', err);
        return null;
      })
      .finally(() => clearTimeout(timer));
  }

  return {
    photos: remote.filter((photo) => photo.id !== profilePhotoId),
    hiddenIds: new Set([...deletedIds, ...remote.map((photo) => photo.id)]),
  };
}

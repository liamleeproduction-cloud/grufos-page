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

  const profilePhotoId = await matchProfilePhotoId(service, photographerId, avatar, remote);

  return {
    photos: remote.filter((photo) => photo.id !== profilePhotoId),
    hiddenIds: new Set([...deletedIds, ...remote.map((photo) => photo.id)]),
  };
}

/** Firebase gallery photos for the home page, without any photographer's profile photo. */
export async function loadHomeGalleryPhotos(): Promise<CustomPhoto[]> {
  const service = await import('./photoService');
  const [photos, avatars] = await Promise.all([
    service.getAllPhotos(),
    service.getProfileImages().catch((err) => {
      console.error('Error loading profile images from Firebase:', err);
      return new Map<string, string>();
    }),
  ]);

  const byOwner = new Map<string, CustomPhoto[]>();
  for (const photo of photos) {
    const ownerPhotos = byOwner.get(photo.photographerId) ?? [];
    ownerPhotos.push(photo);
    byOwner.set(photo.photographerId, ownerPhotos);
  }

  const profilePhotoIds = new Set(
    (
      await Promise.all(
        [...byOwner.entries()].map(([photographerId, ownerPhotos]) =>
          matchProfilePhotoId(service, photographerId, avatars.get(photographerId) ?? null, ownerPhotos),
        ),
      )
    ).filter((id): id is string => Boolean(id)),
  );

  return photos.filter((photo) => !profilePhotoIds.has(photo.id));
}

async function matchProfilePhotoId(
  service: typeof import('./photoService'),
  photographerId: string,
  avatar: string | null,
  photos: CustomPhoto[],
): Promise<string | null> {
  if (!avatar || photos.length === 0) return null;

  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    service.findProfilePhoto(photographerId, avatar, photos),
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

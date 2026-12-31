import type { PhotographerUser } from './auth';
import type { CustomPhoto } from './profileStorage';

// Firebase Firestore collections
export interface FirebasePhotographer {
  id: string;
  name: string;
  image: string;
  imagePath?: string;
  uniqueId: string;
  location?: string;
  /** Canonical visibility flag. Older documents may still use `active`. */
  isActive?: boolean;
  active?: boolean;
  about?: string;
  social?: {
    twitter?: string;
    instagram?: string;
    email?: string;
    facebook?: string;
    linkedin?: string;
    website?: string;
  };
  createdAt: number;
  updatedAt: number;
}

export interface FirebasePhoto {
  id: string;
  title: string;
  photographer: string;
  photographerId: string;
  category: string;
  year: number;
  image: string;
  featured: boolean;
  isActive?: boolean;
  createdAt: number;
  storagePath?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  contentType?: 'image/webp';
  source?: 'seed' | 'upload';
}

export interface FirebaseCategory {
  name: string;
  slug: string;
  description: string;
}

export interface FirebaseUser {
  uid: string;
  email: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  metadata?: {
    lastSignInAt?: number;
    creationTime?: number;
  };
}

// Mappers from localStorage to Firebase types
export function mapPhotographerToFirebase(
  photographer: PhotographerUser & { social?: FirebasePhotographer['social'] },
): FirebasePhotographer {
  return {
    id: photographer.uniqueId,
    name: photographer.name,
    image: photographer.image,
    uniqueId: photographer.uniqueId,
    location: photographer.location,
    social: photographer.social,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function mapPhotoToFirebase(photo: CustomPhoto): FirebasePhoto {
  return {
    id: photo.id || `photo-${Date.now()}`,
    title: photo.title,
    photographer: photo.photographer,
    photographerId: photo.photographerId,
    category: photo.category,
    year: photo.year,
    image: photo.image,
    featured: photo.featured || false,
    createdAt: photo.createdAt || Date.now(),
  };
}

export function photographerIsActive(
  photographer: Pick<FirebasePhotographer, 'isActive' | 'active'> | undefined,
): boolean {
  if (!photographer) return false;
  if (typeof photographer.isActive === 'boolean') return photographer.isActive;
  if (typeof photographer.active === 'boolean') return photographer.active;
  return true;
}

export function photoIsActive(photo: Pick<FirebasePhoto, 'isActive'> | undefined): boolean {
  return photo?.isActive !== false;
}

export function mapFirebaseToPhotographer(firebasePhotographer: FirebasePhotographer): PhotographerUser {
  return {
    uniqueId: firebasePhotographer.uniqueId,
    name: firebasePhotographer.name,
    email: firebasePhotographer.social?.email ?? '',
    image: firebasePhotographer.image,
    location: firebasePhotographer.location,
  };
}

export function mapFirebaseToPhoto(firebasePhoto: FirebasePhoto): CustomPhoto {
  return {
    id: firebasePhoto.id,
    title: firebasePhoto.title,
    photographer: firebasePhoto.photographer,
    photographerId: firebasePhoto.photographerId,
    category: firebasePhoto.category,
    year: firebasePhoto.year,
    image: firebasePhoto.image,
    featured: firebasePhoto.featured,
    isActive: firebasePhoto.isActive,
    createdAt: firebasePhoto.createdAt,
    storagePath: firebasePhoto.storagePath,
    source: firebasePhoto.source,
    width: firebasePhoto.width,
    height: firebasePhoto.height,
    sizeBytes: firebasePhoto.sizeBytes,
  };
}

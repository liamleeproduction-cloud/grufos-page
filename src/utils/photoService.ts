import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, getMetadata, ref, uploadBytes } from 'firebase/storage';
import { ensureAuth, getFirebase } from './firebase';
import {
  mapFirebaseToPhoto,
  photoIsActive,
  photographerIsActive,
  type FirebasePhoto,
  type FirebasePhotographer,
} from './firebase-types';
import { encodingKey, fingerprintDistance, imageToWebp } from './imageToWebp';
import type { CustomPhoto } from './profileStorage';

// Keep in sync with storage.rules.
export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
export const MAX_WEBP_BYTES = 5 * 1024 * 1024;
/** Gallery photos each photographer may keep, including seeded photos. */
export const MAX_PHOTOS_PER_PHOTOGRAPHER = 15;

export function photographerPhotoLimitMessage(): string {
  return `Puedes tener como máximo ${MAX_PHOTOS_PER_PHOTOGRAPHER} fotos. Elimina alguna para subir otra.`;
}

const PHOTO_MAX_WIDTH = 1920;
const AVATAR_MAX_WIDTH = 800;
const CACHE_CONTROL = 'public, max-age=31536000';

export interface NewPhotoMeta {
  title: string;
  photographer: string;
  photographerId: string;
  category: string;
  year: number;
  featured?: boolean;
}

async function convertAndUpload(source: Blob, storagePath: string, maxWidth: number) {
  if (source.size > MAX_SOURCE_BYTES) {
    throw new Error('La imagen excede el límite de 20MB.');
  }
  // Stored images can't be read back as pixels (no bucket CORS), so record what
  // findProfilePhoto() needs to recognize the same picture as avatar and gallery photo.
  const webp = await imageToWebp(source, {
    maxWidth,
    identify: true,
    counterpartMaxWidth: maxWidth === AVATAR_MAX_WIDTH ? PHOTO_MAX_WIDTH : AVATAR_MAX_WIDTH,
  });
  if (webp.blob.size > MAX_WEBP_BYTES) {
    throw new Error('La imagen convertida a WebP supera 5MB. Usa una imagen más pequeña.');
  }

  await ensureAuth();
  const objectRef = ref(getFirebase().storage, storagePath);
  const customMetadata: Record<string, string> = { width: String(webp.width), height: String(webp.height) };
  if (webp.fingerprint) customMetadata.fingerprint = webp.fingerprint;
  if (webp.counterpart) customMetadata.counterpart = webp.counterpart;
  await uploadBytes(objectRef, webp.blob, {
    contentType: 'image/webp',
    cacheControl: CACHE_CONTROL,
    customMetadata,
  });
  const url = await getDownloadURL(objectRef);
  return { objectRef, url, ...webp };
}

function newPhotoId(): string {
  // crypto.randomUUID is missing on plain-HTTP LAN origins (dev:host).
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `up-${Date.now().toString(36)}-${rand}`;
}

/** Converts the image to WebP, stores it in Firebase Storage and records it in Firestore `photos`. */
export async function uploadPhoto(source: Blob, meta: NewPhotoMeta): Promise<CustomPhoto> {
  await ensureAuth();
  const existing = await getPhotosByPhotographer(meta.photographerId);
  if (existing.length >= MAX_PHOTOS_PER_PHOTOGRAPHER) {
    throw new Error(photographerPhotoLimitMessage());
  }

  const id = newPhotoId();
  const storagePath = `photos/${meta.photographerId}/${id}.webp`;
  const uploaded = await convertAndUpload(source, storagePath, PHOTO_MAX_WIDTH);

  const photo: FirebasePhoto = {
    id,
    title: meta.title,
    photographer: meta.photographer,
    photographerId: meta.photographerId,
    category: meta.category,
    year: Math.trunc(meta.year),
    featured: meta.featured ?? false,
    isActive: true,
    image: uploaded.url,
    storagePath,
    width: uploaded.width,
    height: uploaded.height,
    sizeBytes: uploaded.blob.size,
    contentType: 'image/webp',
    source: 'upload',
    createdAt: Date.now(),
  };

  try {
    await setDoc(doc(getFirebase().db, 'photos', id), photo);
  } catch (err) {
    await deleteObject(uploaded.objectRef).catch(() => undefined);
    throw err;
  }
  return mapFirebaseToPhoto(photo);
}

/** Converts the avatar to WebP, stores it and points `photographers/{id}.image` at it. */
export async function uploadAvatar(source: Blob, photographerId: string): Promise<string> {
  const imagePath = `photographers/${photographerId}/avatar.webp`;
  const { url } = await convertAndUpload(source, imagePath, AVATAR_MAX_WIDTH);
  await setDoc(
    doc(getFirebase().db, 'photographers', photographerId),
    { id: photographerId, uniqueId: photographerId, image: url, imagePath, updatedAt: Date.now() },
    { merge: true },
  );
  return url;
}

/** Returns the profile image URL stored in `photographers/{id}.image`, keyed by photographer id. */
export async function getProfileImages(): Promise<Map<string, string>> {
  const snap = await getDocs(collection(getFirebase().db, 'photographers'));
  const images = new Map<string, string>();
  for (const d of snap.docs) {
    const data = d.data() as Partial<FirebasePhotographer>;
    if (!photographerIsActive(data)) continue;
    if (typeof data.image === 'string' && /^https?:\/\//.test(data.image)) images.set(d.id, data.image);
  }
  return images;
}

interface ImageIdentity {
  md5?: string;
  width: number;
  height: number;
  encoding: string;
  fingerprint?: string;
  counterpart?: string;
}

// Largest mean color difference still treated as the same picture.
const MAX_FINGERPRINT_DISTANCE = 6;

// Keyed by download URL, which changes whenever an avatar is replaced.
const identities = new Map<string, Promise<ImageIdentity>>();

function getImageIdentity(url: string, storagePath: string): Promise<ImageIdentity> {
  let identity = identities.get(url);
  if (!identity) {
    identity = getMetadata(ref(getFirebase().storage, storagePath)).then((meta) => {
      const custom = meta.customMetadata ?? {};
      const width = Number(custom.width) || 0;
      const height = Number(custom.height) || 0;
      return {
        md5: meta.md5Hash,
        width,
        height,
        encoding: encodingKey(width, height, meta.size),
        fingerprint: custom.fingerprint,
        counterpart: custom.counterpart,
      };
    });
    identity.catch(() => identities.delete(url));
    identities.set(url, identity);
  }
  return identity;
}

function sameShape(a: { width?: number; height?: number }, b: { width?: number; height?: number }): boolean {
  if (!a.width || !a.height || !b.width || !b.height) return false;
  const ratio = a.width / a.height / (b.width / b.height);
  return Math.abs(ratio - 1) < 0.02;
}

/** Lower is closer; Infinity means the images differ. */
function imageDistance(avatar: ImageIdentity, photo: ImageIdentity): number {
  if (avatar.md5 && avatar.md5 === photo.md5) return -1;
  if (avatar.fingerprint && photo.fingerprint) {
    const distance = fingerprintDistance(avatar.fingerprint, photo.fingerprint);
    return distance <= MAX_FINGERPRINT_DISTANCE ? distance : Infinity;
  }
  // One side predates fingerprints: compare with its exact encoding instead.
  if (avatar.counterpart === photo.encoding || photo.counterpart === avatar.encoding) return 0;
  return Infinity;
}

type GalleryPhoto = Pick<CustomPhoto, 'id' | 'image' | 'storagePath' | 'source' | 'width' | 'height' | 'sizeBytes'>;

/** Returns the id of the gallery photo showing the same picture as the avatar, if any. */
export async function findProfilePhoto(
  photographerId: string,
  avatarUrl: string,
  photos: GalleryPhoto[],
): Promise<string | null> {
  const avatarPath = `photographers/${photographerId}/avatar.webp`;
  if (!avatarUrl.includes(encodeURIComponent(avatarPath))) return null;

  const avatar = await getImageIdentity(avatarUrl, avatarPath);
  const candidates = photos.filter((photo): photo is GalleryPhoto & { storagePath: string } => {
    if (!photo.storagePath || !sameShape(avatar, photo)) return false;
    const encoding = encodingKey(photo.width ?? 0, photo.height ?? 0, photo.sizeBytes ?? 0);
    if (encoding === avatar.encoding || encoding === avatar.counterpart) return true;
    // Seeded photos carry no identifying metadata.
    if (photo.source !== 'upload') return false;
    return Boolean(avatar.fingerprint) || (photo.width ?? 0) > AVATAR_MAX_WIDTH;
  });

  const distances = await Promise.all(
    candidates.map((photo) =>
      getImageIdentity(photo.image, photo.storagePath)
        .then((identity) => imageDistance(avatar, identity))
        .catch(() => Infinity),
    ),
  );
  const closest = Math.min(...distances);
  return closest === Infinity ? null : candidates[distances.indexOf(closest)].id;
}

export async function getPhotosByPhotographer(photographerId: string): Promise<CustomPhoto[]> {
  const snap = await getDocs(
    query(collection(getFirebase().db, 'photos'), where('photographerId', '==', photographerId)),
  );
  return snap.docs
    .map((d) => mapFirebaseToPhoto({ ...(d.data() as FirebasePhoto), id: d.id }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Every photo currently stored in Firestore, including uploads. */
export async function getAllPhotos(): Promise<CustomPhoto[]> {
  const snap = await getDocs(collection(getFirebase().db, 'photos'));
  return snap.docs
    .map((d) => mapFirebaseToPhoto({ ...(d.data() as FirebasePhoto), id: d.id }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function isPublicPhoto(photo: CustomPhoto): boolean {
  return photoIsActive(photo);
}

/** Ids of seeded photos their owners deleted, for one photographer or for everyone. */
export async function getDeletedPhotoIds(photographerId?: string): Promise<Set<string>> {
  const deleted = collection(getFirebase().db, 'deletedPhotos');
  const snap = await getDocs(photographerId ? query(deleted, where('photographerId', '==', photographerId)) : deleted);
  return new Set(snap.docs.map((d) => d.id));
}

export async function deletePhoto(
  photo: Pick<CustomPhoto, 'id' | 'storagePath' | 'photographerId' | 'source'>,
): Promise<void> {
  await ensureAuth();
  const { db, storage } = getFirebase();
  const photoRef = doc(db, 'photos', photo.id);
  if (photo.source === 'seed') {
    // Record the deletion so older clients that still look for a seeded copy keep it hidden.
    const batch = writeBatch(db);
    batch.set(doc(db, 'deletedPhotos', photo.id), {
      photographerId: photo.photographerId,
      deletedAt: serverTimestamp(),
    });
    batch.delete(photoRef);
    await batch.commit();
  } else {
    await deleteDoc(photoRef);
  }
  if (photo.storagePath) {
    await deleteObject(ref(storage, photo.storagePath)).catch((err) => {
      if (err?.code !== 'storage/object-not-found') throw err;
    });
  }
}

import { collection, deleteDoc, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { ensureAuth, getFirebase } from './firebase';
import { mapFirebaseToPhoto, type FirebasePhoto } from './firebase-types';
import { imageToWebp } from './imageToWebp';
import type { CustomPhoto } from './profileStorage';

// Keep in sync with storage.rules.
export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
export const MAX_WEBP_BYTES = 5 * 1024 * 1024;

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
  const webp = await imageToWebp(source, { maxWidth });
  if (webp.blob.size > MAX_WEBP_BYTES) {
    throw new Error('La imagen convertida a WebP supera 5MB. Usa una imagen más pequeña.');
  }

  await ensureAuth();
  const objectRef = ref(getFirebase().storage, storagePath);
  await uploadBytes(objectRef, webp.blob, {
    contentType: 'image/webp',
    cacheControl: CACHE_CONTROL,
    customMetadata: { width: String(webp.width), height: String(webp.height) },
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

export async function getPhotosByPhotographer(photographerId: string): Promise<CustomPhoto[]> {
  const snap = await getDocs(
    query(collection(getFirebase().db, 'photos'), where('photographerId', '==', photographerId)),
  );
  return snap.docs
    .map((d) => mapFirebaseToPhoto({ ...(d.data() as FirebasePhoto), id: d.id }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deletePhoto(photo: Pick<CustomPhoto, 'id' | 'storagePath'>): Promise<void> {
  await ensureAuth();
  const { db, storage } = getFirebase();
  await deleteDoc(doc(db, 'photos', photo.id));
  if (photo.storagePath) {
    await deleteObject(ref(storage, photo.storagePath)).catch((err) => {
      if (err?.code !== 'storage/object-not-found') throw err;
    });
  }
}

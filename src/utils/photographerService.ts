import { collection, doc, getDoc, getDocs, updateDoc } from 'firebase/firestore';
import { ensureAuth, getFirebase } from './firebase';
import {
  photographerIsActive,
  type FirebasePhotographer,
} from './firebase-types';

export interface PhotographerSocial {
  twitter?: string;
  instagram?: string;
  email?: string;
  facebook?: string;
  linkedin?: string;
  website?: string;
}

export interface PublicPhotographer {
  uniqueId: string;
  name: string;
  image: string;
  location: string;
  about: string;
  social: PhotographerSocial;
  isActive: boolean;
}

export interface PhotographerProfileUpdate {
  name: string;
  location: string;
  about: string;
  social: PhotographerSocial;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asSocial(value: unknown): PhotographerSocial {
  if (!value || typeof value !== 'object') return {};
  const social = value as Record<string, unknown>;
  const next: PhotographerSocial = {};
  for (const key of ['twitter', 'instagram', 'email', 'facebook', 'linkedin', 'website'] as const) {
    const entry = social[key];
    if (typeof entry === 'string' && entry.trim()) next[key] = entry.trim();
  }
  return next;
}

function mapPhotographer(id: string, data: Partial<FirebasePhotographer>): PublicPhotographer {
  return {
    uniqueId: asString(data.uniqueId) || id,
    name: asString(data.name) || id,
    image: asString(data.image),
    location: asString(data.location),
    about: asString(data.about),
    social: asSocial(data.social),
    isActive: photographerIsActive(data),
  };
}

/** Every photographer stored in Firestore, including inactive profiles. */
export async function getPhotographers(): Promise<PublicPhotographer[]> {
  const snap = await getDocs(collection(getFirebase().db, 'photographers'));
  return snap.docs
    .map((d) => mapPhotographer(d.id, d.data() as Partial<FirebasePhotographer>))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/** Active photographers for the public directory. */
export async function getActivePhotographers(): Promise<PublicPhotographer[]> {
  return (await getPhotographers()).filter((photographer) => photographer.isActive);
}

export async function getPhotographer(photographerId: string): Promise<PublicPhotographer | null> {
  const snap = await getDoc(doc(getFirebase().db, 'photographers', photographerId));
  if (!snap.exists()) return null;
  return mapPhotographer(snap.id, snap.data() as Partial<FirebasePhotographer>);
}

/** Saves the signed-in photographer's public profile fields to Firestore. */
export async function savePhotographerProfile(
  photographerId: string,
  update: PhotographerProfileUpdate,
): Promise<void> {
  await ensureAuth();
  // updateDoc replaces `social` as a whole, so a cleared link is removed.
  await updateDoc(doc(getFirebase().db, 'photographers', photographerId), {
    id: photographerId,
    uniqueId: photographerId,
    name: update.name,
    location: update.location,
    about: update.about,
    social: Object.fromEntries(
      Object.entries(update.social).filter(([, value]) => typeof value === 'string' && value.trim()),
    ),
    updatedAt: Date.now(),
  });
}

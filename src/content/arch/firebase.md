---
title: "Firebase Integration Documentation"
slug: "firebase-integration"
---

# Firebase Integration for GRUFOS

## Overview

This document describes the Firebase integration structure for the GRUFOS photographic collective application. The system uses Firestore as the primary database with authentication handled through Firebase Auth.

## Data Models

### Firebase Photographer

```typescript
export interface FirebasePhotographer {
  id: string;          // Firestore document ID (photographer uniqueId)
  name: string;        // Photographer name
  image: string;       // Profile image URL
  uniqueId: string;    // Unique identifier
  location?: string;   // Optional location
  isActive?: boolean;  // Public visibility; older docs may still use `active`
  social?: {
    twitter?: string;
    instagram?: string;
    email?: string;
    facebook?: string;
    linkedin?: string;
    website?: string;
  };
  createdAt: number;   // Timestamp when first created
  updatedAt: number;   // Last update timestamp
}
```

### Firebase Photo

```typescript
export interface FirebasePhoto {
  id: string;          // Unique photo ID
  title: string;       // Photo title
  photographer: string; // Photographer name
  photographerId: string; // Photographer uniqueId
  category: string;    // Photo category
  year: number;        // Year taken
  image: string;       // Image URL (optimized to WebP/AVIF)
  featured: boolean;   // Featured status
  isActive?: boolean;  // Public visibility; missing means visible
  createdAt: number;   // Creation timestamp
}
```

### Firebase User

```typescript
export interface FirebaseUser {
  uid: string;         // Firebase UID
  email: string | null; // User email (can be null for anonymous)
  displayName?: string | null; // Display name
  photoURL?: string | null; // Profile photo URL
  metadata?: {
    lastSignInAt?: number;
    creationTime?: number;
  };
}
```

## Mapper Functions

### photographer ⇄ Firebase

```typescript
// LocalStorage → Firebase
mapPhotographerToFirebase(photographer: PhotographerUser): FirebasePhotographer

// Firebase → LocalStorage  
mapFirebaseToPhotographer(firebasePhotographer: FirebasePhotographer): PhotographerUser
```

### photo ⇄ Firebase

```typescript
// LocalStorage → Firebase
mapPhotoToFirebase(photo: CustomPhoto): FirebasePhoto

// Firebase → LocalStorage
mapFirebaseToPhoto(firebasePhoto: FirebasePhoto): CustomPhoto
```

## Authentication Flow

### Accounts

Photographers sign in with Firebase email/password. There is no public sign-up. Each account
is linked to a photographer through the `photographerId` custom claim, which only the Admin SDK can set.

```bash
# Creates the account if needed and prints a password setup link
npm run link:photographer -- jane-doe jane@example.com

# Removes access
npm run link:photographer -- --unlink jane@example.com
```

An account without a `photographerId` claim, or whose photographer profile is missing or
inactive, cannot sign in.

### Login

```typescript
import { loginPhotographer, subscribeToAuthChange } from './utils/auth';

const session = await loginPhotographer('email@example.com', 'password');

// Subscribe to auth changes
const unsubscribe = subscribeToAuthChange((session) => {
  // Update UI based on session
  if (session) {
    // User is logged in
  } else {
    // User is logged out
  }
});

// Cleanup
unsubscribe();
```

### Logout

```typescript
import { logoutPhotographer } from './utils/auth';

await logoutPhotographer();
// Dispatches AUTH_CHANGE_EVENT with null detail
```

### Profile Management

#### Save Custom Profile

```typescript
import { saveCustomProfile } from './utils/profileStorage';

saveCustomProfile({
  uniqueId: 'photographer-id',
  name: 'Updated Name',
  image: 'https://example.com/new-image.jpg',
  location: 'New Location',
  about: 'Updated bio',
  social: {
    instagram: 'https://instagram.com/new',
    website: 'https://new-website.com'
  }
});
```

#### Load Custom Profile

```typescript
import { getCustomProfile } from './utils/profileStorage';

const customProfile = getCustomProfile('photographer-id');
// Returns PhotographerProfileData or null
```

#### Remove Custom Profile

```typescript
// The profile remains in localStorage; use localStorage.removeItem()
// Key format: grufos_profile_{uniqueId}
```

## Photo Management

### Save Custom Photos

```typescript
import { saveCustomPhotos, addCustomPhoto, removeCustomPhoto } from './utils/profileStorage';

const newPhoto = addCustomPhoto({
  title: 'New Photo Title',
  photographer: 'Jane Doe',
  photographerId: 'jane-doe',
  category: 'Nature',
  year: 2024,
  image: 'https://picsum.photos/seed/test/800/600',
  featured: true
});

// Remove a photo by ID
removeCustomPhoto('jane-doe', 'custom-123456-abcdef');
```

### Load Custom Photos

```typescript
import { getCustomPhotos } from './utils/profileStorage';

const photos = getCustomPhotos('photographer-id');
// Returns CustomPhoto[] or empty array
```

## Image Optimization

Astro automatically optimizes images through the config:

```javascript
// astro.config.mjs
export default defineConfig({
  integrations: [react()],
  site: "https://grufos-29e52.web.app",
  images: {
    service: {
      formats: ['webp', 'avif'], // Automatic conversion
    },
  },
});
```

- All images from `picsum.photos` are converted to WebP/AVIF formats
- Reduces image size by ~30-50% compared to original
- Maintains visual quality with modern codecs

## Firestore and Storage Structure

Every image is stored in Firebase Storage as **WebP**. Each Firestore document keeps the
metadata and the download URL that points at the image.

```
storage:
  photos/{photographerId}/{photoId}.webp      # seeded ids: 001..038, uploads: up-<time>-<rand>
  photographers/{uniqueId}/avatar.webp

collection: "photographers"
  doc: {uniqueId}
    fields: {
      id, uniqueId: string,
      name: string,
      image: string,        # Storage download URL (WebP)
      imagePath: string,    # Storage path of the avatar
      location: string | null,
      isActive: boolean,
      active: boolean,        # legacy alias kept in sync by the migration
      social: map,
      about: string,        # Markdown body
      createdAt, updatedAt: number (ms)
    }

collection: "photos"
  doc: {photoId}
    fields: {
      id, title, photographer, photographerId, category: string,
      year: number,
      featured: boolean,
      isActive: boolean,
      image: string,        # Storage download URL (WebP)
      storagePath: string,
      width, height, sizeBytes: number,
      contentType: "image/webp",
      source: "seed" | "upload",
      createdAt: number (ms)
    }

collection: "deletedPhotos"
  doc: {photoId}            # seeded photo its owner deleted
    fields: { photographerId: string, deletedAt: timestamp }

collection: "categories"
  doc: {slug}
    fields: { name, slug, description: string }
```

## Migrating the Markdown content

The original Markdown collections were migrated into Firestore and Storage. The live site
now reads only Firebase. `scripts/migrate-to-firebase.mjs` remains for a one-time import if
those Markdown files are restored: it downloads each image, converts it to WebP with `sharp`
(photos max 1920px wide, avatars max 800px, quality 82), uploads it to Storage and writes
the Firestore documents. It is safe to re-run: images that already exist in Storage are
reused unless `--force` is passed, and seeded photos their owners deleted are skipped.

```bash
# Service account JSON from Firebase console > Project settings > Service accounts
export FIREBASE_SERVICE_ACCOUNT="$(cat service-account.json)"
npm run migrate:firebase -- --dry-run   # parse + convert only, no writes
npm run migrate:firebase
```

## Uploading from the profile editor

`/perfil` uploads go through `src/utils/photoService.ts`:

1. `imageToWebp()` (`src/utils/imageToWebp.ts`) decodes the file in the browser and re-encodes
   it with `canvas.toBlob(..., 'image/webp', 0.82)`, capped at 1920px wide (800px for avatars).
   Avatars and gallery photos can only be added by uploading a file.
2. `ensureAuth()` checks that a photographer is signed in with Firebase Auth.
   `uploadPhoto()` also counts that photographer's current `photos` and refuses the
   upload when they already have `MAX_PHOTOS_PER_PHOTOGRAPHER` (15) images, seeded or uploaded.
3. The WebP blob is uploaded to Storage, then a `photos/{id}` document is written with
   the download URL and metadata. Deleting a photo removes both. Deleting a seeded photo also
   writes `deletedPhotos/{id}` in the same batch. The photographer gallery and home page
   read the live `photos` collection, so a deleted photo disappears as soon as its document
   is removed.

The editor's gallery labels the photo that matches the current avatar as "Foto de perfil".
`findProfilePhoto()` compares Storage metadata, because the bucket has no CORS setup for reading
pixels: identical files match by MD5, and uploads record a small color `fingerprint` plus the
`counterpart` encoding at the other size limit in their custom metadata.

Firebase is initialized lazily in `src/utils/firebase.ts`. The web config can be overridden
with `PUBLIC_FIREBASE_*` env vars.

## Security rules

- `firestore.rules`: everyone can read `photos`, `deletedPhotos`, `photographers` and `categories`. A
  photographer can create `photos` docs for their own `photographerId` that pass field
  validation (`source == "upload"`, `contentType == "image/webp"`, `storagePath` matching the
  id) and delete any of their own photos. A `deletedPhotos` record can only be created in the
  batch that deletes the owner's seeded photo. They may update their own public profile fields
  (`name`, `location`, `about`, `social`) and avatar, but not `isActive`.
- `storage.rules`: public read. A photographer can upload `image/webp` up to 5MB to their own
  `photos/{photographerId}/up-*.webp` and `photographers/{id}/avatar.webp`, and delete any image
  in their own `photos/{photographerId}/` folder. Seeded images can only be written by the
  migration script (admin SDK).

Enable Cloud Storage in the Firebase console first, then run `npm run deploy:firebase` to
enable the email/password sign-in provider and deploy the Firestore and Storage rules.

## Contact form

`/contacto` calls the `submitContact` Cloud Function in `functions/`. The function validates the
message, stores it in the private `contactMessages` collection, and emails the owner in plain text
with the visitor as Reply-To. If the email fails, the message stays stored and `emailStatus` records
`failed` or `skipped`.

Spam protection: a hidden honeypot field, length limits, and hourly
limits of 5 messages per IP, 3 per email address, and 100 overall. Cloud Functions requires the Blaze plan.

Setup before the first deploy:

1. Optional: register the web app in Firebase App Check with a reCAPTCHA Enterprise key, put the public
   site key in `PUBLIC_FIREBASE_APPCHECK_SITE_KEY` (or the fallback in `src/utils/firebase.ts`), publish
   the site, and only then set `enforceAppCheck: !isEmulator` in `functions/src/index.ts`.
2. `cd functions && npm install && cp .env.example .env` and fill in the recipient and SMTP settings.
3. Store the SMTP password or API key: `npx -y firebase-tools@latest functions:secrets:set SMTP_PASSWORD`.
   Gmail requires a 16-character app password from https://myaccount.google.com/apppasswords.
4. Deploy: `npm run deploy:functions`, then rebuild and publish the site with `npm run deploy:hosting`.
5. Optionally add a Firestore TTL policy on `contactRateLimits.expiresAt` and a billing budget alert.

## Hosting

The static site is served by Firebase Hosting at https://grufos-29e52.web.app. Run
`npm run deploy:hosting` to build the site and deploy `dist/` to Firebase Hosting. This
command deploys only the site. `npm run deploy:firebase` still handles Auth, Firestore and Storage,
and `npm run deploy:functions` deploys the Cloud Functions.

## Local development with emulators

```bash
npm --prefix functions install && npm --prefix functions run build
npx -y firebase-tools@latest emulators:start --only auth,firestore,storage,functions
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 npm run migrate:firebase
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 PHOTOGRAPHER_PASSWORD=secret123 npm run link:photographer -- jane-doe jane@example.com
PUBLIC_FIREBASE_USE_EMULATORS=true npm run dev
```

## Development Tips

- Photographer pages, bios, social links, galleries, and the profile editor all read from
  Firestore. There are no Astro content collections.
- Photographer routes are generated at build time from the `photographers` collection
  (`src/utils/photographerService.ts`). Name, location, about text and social links load
  in the browser. The signed-in owner can edit those fields on their public profile page,
  and `/perfil` writes the same fields back to `photographers/{id}`.
- `/fotografos` and each photographer's page load the profile image from `photographers/{id}.image`
  in the browser (`src/components/PhotographerAvatar.tsx`), so a new avatar appears without a rebuild.
- Public photographer lists and pages only show profiles whose `isActive` flag is not `false`.
  Older documents may still use `active`; both are treated as the visibility flag.
- The gallery on each photographer's page shows that photographer's active `photos` from Firebase
  except the one used as profile photo (`src/utils/publicGallery.ts`). Photos with
  `isActive == false` stay hidden.
- Each photographer may keep at most `MAX_PHOTOS_PER_PHOTOGRAPHER` photos
  (`src/utils/photoService.ts`). Change that constant to raise or lower the limit for everyone.
  The profile editor and `uploadPhoto()` both use it.
- The home page gallery loads photos from the Firestore `photos` collection in the browser
  (`src/components/BentoGalleryComponent.tsx`), leaving out each photographer's profile photo
  the same way the photographer pages do. Uploaded photos appear without a rebuild, and
  deleted or inactive photos stay gone. Photos from inactive photographers are hidden too.
- Use the mapper functions in `src/utils/firebase-types.ts` for consistent data transformation.

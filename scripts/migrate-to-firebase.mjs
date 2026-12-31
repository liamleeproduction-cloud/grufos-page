// One-time migration of the Markdown content collections to Firestore, with every
// image converted to WebP and stored in Firebase Storage.
//
// Usage:
//   FIREBASE_SERVICE_ACCOUNT='{"type":"service_account",...}' npm run migrate:firebase
//   npm run migrate:firebase -- --dry-run   # parse + convert, no writes
//   npm run migrate:firebase -- --force     # re-upload images that already exist
//
// Credentials: FIREBASE_SERVICE_ACCOUNT (JSON string), GOOGLE_APPLICATION_CREDENTIALS,
// or the Firebase emulators (FIRESTORE_EMULATOR_HOST + FIREBASE_STORAGE_EMULATOR_HOST).
// These can also be set in a local, gitignored .env file.

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import matter from 'gray-matter';
import sharp from 'sharp';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage, getDownloadURL } from 'firebase-admin/storage';

if (existsSync('.env')) process.loadEnvFile('.env');

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'grufos-29e52';
const BUCKET = process.env.FIREBASE_STORAGE_BUCKET || 'grufos-29e52.firebasestorage.app';
const CONTENT_DIR = path.resolve('src/content');

const PHOTO_MAX_WIDTH = 1920;
const AVATAR_MAX_WIDTH = 800;
const WEBP_QUALITY = 82;

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has('--dry-run');
const FORCE = args.has('--force');

function initFirebase() {
  const usingEmulators =
    process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  let credential;
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    credential = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT));
  } else if (!usingEmulators) {
    credential = applicationDefault();
  }
  initializeApp({ projectId: PROJECT_ID, storageBucket: BUCKET, ...(credential && { credential }) });
  return { db: getFirestore(), bucket: getStorage().bucket() };
}

async function readCollection(name) {
  const dir = path.join(CONTENT_DIR, name);
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.md')).sort();
  return Promise.all(
    files.map(async (file) => {
      const { data, content } = matter(await fs.readFile(path.join(dir, file), 'utf8'));
      return { id: path.basename(file, '.md'), data, body: content.trim() };
    }),
  );
}

async function toWebp(source, maxWidth) {
  let input;
  if (/^https?:\/\//.test(source)) {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`GET ${source} -> ${res.status}`);
    input = Buffer.from(await res.arrayBuffer());
  } else {
    input = await fs.readFile(path.resolve('public', source.replace(/^\//, '')));
  }
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer({ resolveWithObject: true });
  return { buffer: data, width: info.width, height: info.height, sizeBytes: info.size };
}

// Returns the Storage path, download URL and image dimensions for `source`, reusing an
// existing object unless --force is set.
async function storeImage(bucket, source, storagePath, maxWidth) {
  const file = bucket?.file(storagePath);
  if (!DRY_RUN && !FORCE) {
    const [exists] = await file.exists();
    if (exists) {
      const [meta] = await file.getMetadata();
      return {
        storagePath,
        url: await getDownloadURL(file),
        width: Number(meta.metadata?.width) || null,
        height: Number(meta.metadata?.height) || null,
        sizeBytes: Number(meta.size),
        reused: true,
      };
    }
  }

  const img = await toWebp(source, maxWidth);
  if (DRY_RUN) {
    return { storagePath, url: `(dry-run) ${storagePath}`, ...img, buffer: undefined };
  }

  await file.save(img.buffer, {
    resumable: false,
    contentType: 'image/webp',
    metadata: {
      cacheControl: 'public, max-age=31536000, immutable',
      metadata: {
        firebaseStorageDownloadTokens: randomUUID(),
        width: String(img.width),
        height: String(img.height),
        originalSource: source,
      },
    },
  });
  return {
    storagePath,
    url: await getDownloadURL(file),
    width: img.width,
    height: img.height,
    sizeBytes: img.sizeBytes,
    reused: false,
  };
}

async function upsert(db, collection, id, data) {
  if (DRY_RUN) return;
  const ref = db.collection(collection).doc(id);
  const snap = await ref.get();
  const now = Date.now();
  await ref.set(
    { ...data, createdAt: snap.exists ? snap.get('createdAt') ?? now : now, updatedAt: now },
    { merge: true },
  );
}

function log(kind, id, img) {
  const status = DRY_RUN ? 'dry-run' : !img ? 'saved' : img.reused ? 'reused' : 'uploaded';
  const size = img?.sizeBytes ? ` ${(img.sizeBytes / 1024).toFixed(0)} KB` : '';
  console.log(`  ${kind} ${id}: ${status}${size}`);
}

async function main() {
  const { db, bucket } = DRY_RUN ? { db: null, bucket: null } : initFirebase();
  console.log(
    `Migrating to project ${PROJECT_ID} (bucket ${BUCKET})${DRY_RUN ? ' [dry run]' : ''}${FORCE ? ' [force]' : ''}`,
  );

  const [categories, photographers, photos] = await Promise.all([
    readCollection('categories'),
    readCollection('photographers'),
    readCollection('photos'),
  ]);

  console.log(`Categories (${categories.length})`);
  for (const { id, data, body } of categories) {
    await upsert(db, 'categories', data.slug || id, {
      name: data.name,
      slug: data.slug || id,
      description: body,
    });
    log('category', data.slug || id);
  }

  const failures = [];

  console.log(`Photographers (${photographers.length})`);
  for (const { data, body } of photographers) {
    const uniqueId = data.uniqueId;
    try {
      const img = await storeImage(
        bucket,
        data.image,
        `photographers/${uniqueId}/avatar.webp`,
        AVATAR_MAX_WIDTH,
      );
      await upsert(db, 'photographers', uniqueId, {
        id: uniqueId,
        uniqueId,
        name: data.name,
        image: img.url,
        imagePath: img.storagePath,
        location: data.location ?? null,
        isActive: data.isActive ?? data.active ?? true,
        active: data.isActive ?? data.active ?? true,
        social: data.social ?? {},
        about: body,
      });
      log('photographer', uniqueId, img);
    } catch (err) {
      failures.push(`photographer ${uniqueId}: ${err.message}`);
      console.error(`  photographer ${uniqueId}: FAILED ${err.message}`);
    }
  }

  console.log(`Photos (${photos.length})`);
  // Photos their owners deleted from the profile editor stay deleted.
  const deleted = db ? new Set((await db.collection('deletedPhotos').get()).docs.map((d) => d.id)) : new Set();
  for (const { id, data } of photos) {
    if (deleted.has(id)) {
      console.log(`  photo ${id}: skipped (deleted by its owner)`);
      continue;
    }
    try {
      const img = await storeImage(
        bucket,
        data.image,
        `photos/${data.photographerId}/${id}.webp`,
        PHOTO_MAX_WIDTH,
      );
      await upsert(db, 'photos', id, {
        id,
        title: data.title,
        photographer: data.photographer,
        photographerId: data.photographerId,
        category: data.category,
        year: data.year,
        featured: data.featured ?? false,
        isActive: data.isActive ?? true,
        image: img.url,
        storagePath: img.storagePath,
        width: img.width,
        height: img.height,
        sizeBytes: img.sizeBytes,
        contentType: 'image/webp',
        source: 'seed',
      });
      log('photo', id, img);
    } catch (err) {
      failures.push(`photo ${id}: ${err.message}`);
      console.error(`  photo ${id}: FAILED ${err.message}`);
    }
  }

  if (failures.length) {
    console.error(`\n${failures.length} item(s) failed:\n  ${failures.join('\n  ')}`);
    process.exit(1);
  }
  console.log('\nDone.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

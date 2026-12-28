// Creates or links a Firebase Auth account to a photographer profile.
// The `photographerId` custom claim decides which photos that account may manage.
//
// Usage:
//   npm run link:photographer -- <photographerId> <email>
//   npm run link:photographer -- --unlink <email>
//
// New accounts get a password setup link. Set PHOTOGRAPHER_PASSWORD to choose a password instead.

import { existsSync } from 'node:fs';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

if (existsSync('.env')) process.loadEnvFile('.env');

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'grufos-29e52';
const [first, second] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!first || !second) {
  fail('Usage: npm run link:photographer -- <photographerId> <email>\n       npm run link:photographer -- --unlink <email>');
}

const usingEmulators = process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST;
let credential;
if (process.env.FIREBASE_SERVICE_ACCOUNT) {
  credential = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT));
} else if (!usingEmulators) {
  credential = applicationDefault();
}
initializeApp({ projectId: PROJECT_ID, ...(credential && { credential }) });

const auth = getAuth();
const email = second.trim();

if (first === '--unlink') {
  const user = await auth.getUserByEmail(email);
  const { photographerId, ...rest } = user.customClaims ?? {};
  await auth.setCustomUserClaims(user.uid, rest);
  await auth.revokeRefreshTokens(user.uid);
  console.log(`Unlinked ${email}${photographerId ? ` from ${photographerId}` : ''}.`);
  process.exit(0);
}

const photographerId = first;
const snap = await getFirestore().doc(`photographers/${photographerId}`).get();
if (!snap.exists) {
  fail(`photographers/${photographerId} does not exist. Check the id or run npm run migrate:firebase first.`);
}

const password = process.env.PHOTOGRAPHER_PASSWORD;
let user;
let created = false;
try {
  user = await auth.getUserByEmail(email);
} catch (err) {
  if (err.code !== 'auth/user-not-found') throw err;
  user = await auth.createUser({
    email,
    displayName: snap.get('name') || photographerId,
    ...(password && { password }),
  });
  created = true;
}

if (password && !created) await auth.updateUser(user.uid, { password });

await auth.setCustomUserClaims(user.uid, { ...user.customClaims, photographerId });
console.log(`${created ? 'Created' : 'Linked'} ${email} -> ${photographerId} (uid ${user.uid}).`);

if (created && !password) {
  const link = await auth.generatePasswordResetLink(email);
  console.log(`Send this link to the photographer to set their password:\n${link}`);
}
process.exit(0);

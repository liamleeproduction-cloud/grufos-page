import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { defineInt, defineSecret, defineString } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import nodemailer from 'nodemailer';
import {
  clientIp,
  InvalidContactError,
  isHoneypotFilled,
  nextRateState,
  notificationEmail,
  parseContact,
  RATE_WINDOW_MS,
  rateLimits,
  type ContactMessage,
  type RateState,
} from './contact';

initializeApp();

const recipient = defineString('CONTACT_RECIPIENT_EMAIL', {
  default: '',
  description: 'Inbox that receives new contact messages',
});
const fromEmail = defineString('CONTACT_FROM_EMAIL', {
  default: '',
  description: 'Sender address for contact notifications (defaults to SMTP_USER)',
});
const smtpHost = defineString('SMTP_HOST', { default: 'smtp.gmail.com' });
const smtpPort = defineInt('SMTP_PORT', { default: 465 });
const smtpUser = defineString('SMTP_USER', { default: '', description: 'SMTP username' });
const smtpPassword = defineSecret('SMTP_PASSWORD');

const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true';

async function notifyOwner(contact: ContactMessage): Promise<'sent' | 'skipped' | 'failed'> {
  const to = recipient.value().trim();
  const user = smtpUser.value().trim();
  const pass = smtpPassword.value();
  const from = fromEmail.value().trim() || user;

  if (!to || !user || !pass || !from.includes('@')) {
    logger.warn('Contact notification skipped: email settings are incomplete');
    return 'skipped';
  }

  const port = smtpPort.value();
  const transport = nodemailer.createTransport({
    host: smtpHost.value(),
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  try {
    await transport.sendMail(notificationEmail(contact, to, from));
    return 'sent';
  } catch (err) {
    // The Firebase logger overwrites a `message` field, so the cause goes under `reason`.
    const { code, responseCode, message } = err as { code?: string; responseCode?: number; message?: string };
    logger.error('Contact notification failed', { code, responseCode, reason: message });
    return 'failed';
  }
}

export const submitContact = onCall(
  {
    region: 'us-central1',
    // App Check is not configured on this project, so requiring it rejects every contact request.
    enforceAppCheck: false,
    maxInstances: 5,
    timeoutSeconds: 60,
    memory: '256MiB',
    secrets: [smtpPassword],
  },
  async (request) => {
    // Bots that fill the hidden field get a normal-looking answer.
    if (isHoneypotFilled(request.data)) return { ok: true };

    let contact: ContactMessage;
    try {
      contact = parseContact(request.data);
    } catch (err) {
      if (err instanceof InvalidContactError) throw new HttpsError('invalid-argument', err.message);
      throw err;
    }

    const db = getFirestore();
    const ip = clientIp(request.rawRequest.headers['x-forwarded-for'], request.rawRequest.ip);
    const limits = rateLimits(ip, contact.email);
    const messageRef = db.collection('contactMessages').doc();

    await db.runTransaction(async (tx) => {
      const now = Date.now();
      const refs = limits.map((limit) => db.collection('contactRateLimits').doc(limit.id));
      const snapshots = await tx.getAll(...refs);
      const next = snapshots.map((snap, i) => nextRateState(snap.data() as RateState | undefined, limits[i].max, now));
      if (next.some((state) => !state)) {
        throw new HttpsError('resource-exhausted', 'Too many messages');
      }
      next.forEach((state, i) => {
        tx.set(refs[i], { ...state, expiresAt: Timestamp.fromMillis(state!.windowStart + RATE_WINDOW_MS) });
      });
      tx.set(messageRef, { ...contact, createdAt: FieldValue.serverTimestamp(), emailStatus: 'pending' });
    });

    const emailStatus = await notifyOwner(contact);
    await messageRef.update({ emailStatus }).catch((err) => {
      logger.error('Could not record contact email status', { reason: (err as Error).message });
    });

    return { ok: true };
  },
);

import { createHash } from 'node:crypto';

export interface ContactMessage {
  name: string;
  email: string;
  subject: string;
  message: string;
}

// Keep in sync with CONTACT_LIMITS in src/utils/contact.ts.
export const CONTACT_LIMITS = { name: 100, email: 254, subject: 150, message: 5000 } as const;

const EMAIL_PATTERN = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/;

export class InvalidContactError extends Error {}

function field(data: Record<string, unknown>, key: keyof ContactMessage): string {
  const raw = data[key];
  if (typeof raw !== 'string') throw new InvalidContactError(`${key} is required`);
  const value = key === 'message'
    ? raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim()
    : raw.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  if (!value) throw new InvalidContactError(`${key} is required`);
  if (value.length > CONTACT_LIMITS[key]) throw new InvalidContactError(`${key} is too long`);
  return value;
}

export function isHoneypotFilled(data: unknown): boolean {
  const value = (data as Record<string, unknown> | null)?.website;
  return value !== undefined && value !== null && value !== '';
}

export function parseContact(data: unknown): ContactMessage {
  if (!data || typeof data !== 'object') throw new InvalidContactError('invalid payload');
  const input = data as Record<string, unknown>;
  const contact = {
    name: field(input, 'name'),
    email: field(input, 'email').toLowerCase(),
    subject: field(input, 'subject'),
    message: field(input, 'message'),
  };
  if (!EMAIL_PATTERN.test(contact.email)) throw new InvalidContactError('email is invalid');
  return contact;
}

/** Google's front end appends the connecting address, so the last hop is the trustworthy one. */
export function clientIp(forwardedFor: string | string[] | undefined, fallback?: string): string {
  const header = Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor ?? '';
  const hops = header.split(',').map((hop) => hop.trim()).filter(Boolean);
  return hops.at(-1) ?? fallback ?? 'unknown';
}

export const RATE_WINDOW_MS = 60 * 60 * 1000;

export function rateLimits(ip: string, email: string) {
  const hash = (value: string) => createHash('sha256').update(value).digest('hex');
  return [
    { id: `ip-${hash(ip)}`, max: 5 },
    { id: `email-${hash(email)}`, max: 3 },
    { id: 'global', max: 100 },
  ];
}

export interface RateState {
  windowStart: number;
  count: number;
}

/** Returns the next state, or null when the limit for this window is reached. */
export function nextRateState(state: RateState | undefined, max: number, now: number): RateState | null {
  if (!state || now - state.windowStart >= RATE_WINDOW_MS) return { windowStart: now, count: 1 };
  if (state.count >= max) return null;
  return { windowStart: state.windowStart, count: state.count + 1 };
}

export function notificationEmail(contact: ContactMessage, to: string, from: string) {
  return {
    to,
    from,
    replyTo: { name: contact.name, address: contact.email },
    subject: `[GRUFOS CONTACT FORM] ${contact.subject}`,
    text: [
      `Nombre: ${contact.name}`,
      `Correo: ${contact.email}`,
      `Asunto: ${contact.subject}`,
      '',
      contact.message,
    ].join('\n'),
  };
}

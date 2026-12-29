const test = require('node:test');
const assert = require('node:assert/strict');
const {
  clientIp,
  isHoneypotFilled,
  nextRateState,
  notificationEmail,
  parseContact,
  RATE_WINDOW_MS,
} = require('../lib/contact');

const valid = { name: ' Ana ', email: 'Ana@Example.com', subject: 'Hola', message: 'Mensaje\r\nnuevo' };

test('parses and normalizes a valid message', () => {
  assert.deepEqual(parseContact(valid), {
    name: 'Ana',
    email: 'ana@example.com',
    subject: 'Hola',
    message: 'Mensaje\nnuevo',
  });
});

test('rejects missing, oversized, and malformed fields', () => {
  assert.throws(() => parseContact(null));
  assert.throws(() => parseContact({ ...valid, name: '  ' }));
  assert.throws(() => parseContact({ ...valid, message: 'x'.repeat(5001) }));
  assert.throws(() => parseContact({ ...valid, email: 'a@b.com,c@d.com' }));
  assert.throws(() => parseContact({ ...valid, subject: 42 }));
});

test('flattens line breaks in single-line fields', () => {
  assert.equal(parseContact({ ...valid, subject: 'Hola\r\nBcc: x@y.z' }).subject, 'Hola Bcc: x@y.z');
});

test('detects a filled honeypot', () => {
  assert.equal(isHoneypotFilled({ ...valid, website: '' }), false);
  assert.equal(isHoneypotFilled({ ...valid, website: 'spam' }), true);
});

test('uses the last forwarded address', () => {
  assert.equal(clientIp('1.1.1.1, 2.2.2.2'), '2.2.2.2');
  assert.equal(clientIp(undefined, '3.3.3.3'), '3.3.3.3');
});

test('limits requests within a window and resets afterwards', () => {
  assert.deepEqual(nextRateState(undefined, 2, 0), { windowStart: 0, count: 1 });
  assert.deepEqual(nextRateState({ windowStart: 0, count: 1 }, 2, 10), { windowStart: 0, count: 2 });
  assert.equal(nextRateState({ windowStart: 0, count: 2 }, 2, 10), null);
  assert.deepEqual(nextRateState({ windowStart: 0, count: 2 }, 2, RATE_WINDOW_MS), { windowStart: RATE_WINDOW_MS, count: 1 });
});

test('sends plain text to the owner with the visitor as reply-to', () => {
  const mail = notificationEmail(parseContact(valid), 'owner@example.com', 'site@example.com');
  assert.equal(mail.to, 'owner@example.com');
  assert.equal(mail.replyTo.address, 'ana@example.com');
  assert.equal(mail.html, undefined);
  assert.match(mail.text, /Mensaje\nnuevo/);
});

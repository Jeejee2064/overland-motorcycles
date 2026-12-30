// Signed "book again" links — lets a returning customer get their contact
// details pre-filled without an account. A token is `bookingId.expiry.HMAC`
// and travels in the URL fragment (#r=…), which never reaches server logs.
import crypto from 'crypto';
import { safeCompare } from './admin-auth';

const DAY_MS = 24 * 60 * 60 * 1000;

// Link sent after a rental / copied by the admin (customers often come back a year later).
export const REBOOK_LONG_TTL_MS = 548 * DAY_MS; // ~18 months
// Link requested from the booking page.
export const REBOOK_SHORT_TTL_MS = DAY_MS;

export function rebookHmac(value) {
  const secret = process.env.REBOOK_SECRET;
  if (!secret) return null;
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

/**
 * Full URL of a re-booking link, or null when REBOOK_SECRET / NEXT_PUBLIC_BASE_URL
 * is not configured (callers then simply leave the link out).
 */
export function buildRebookUrl(bookingId, { locale = 'en', ttlMs = REBOOK_LONG_TTL_MS, query = '' } = {}) {
  const expiresAt = Date.now() + ttlMs;
  const signature = rebookHmac(`rebook.v1.${bookingId}.${expiresAt}`);
  const base = process.env.NEXT_PUBLIC_BASE_URL?.replace(/\/$/, '');
  if (!signature || !base) return null;

  const prefix = locale === 'en' ? '' : `/${locale}`;
  return `${base}${prefix}/Booking${query ? `?${query}` : ''}#r=${bookingId}.${expiresAt}.${signature}`;
}

/** Returns the booking id of a genuine, unexpired token, otherwise null. */
export function verifyRebookToken(token) {
  if (typeof token !== 'string' || token.length > 200) return null;
  const [bookingId, expiresAt, signature] = token.split('.');
  if (!bookingId || !expiresAt || !signature) return null;

  const expected = rebookHmac(`rebook.v1.${bookingId}.${expiresAt}`);
  if (!expected || !safeCompare(expected, signature)) return null;
  return Date.now() > Number(expiresAt) ? null : bookingId;
}

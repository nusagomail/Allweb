/**
 * Konfigurasi form kontak dari environment Worker (ADR 0009).
 *
 * - `TURNSTILE_SITE_KEY` (var, publik). Kosong = form nonaktif.
 *   Kunci uji resmi Cloudflare (`1x000…AA`) otomatis dipasangkan dengan secret ujinya,
 *   dipakai lokal/staging sampai pemilik membuat widget sungguhan.
 * - `TURNSTILE_SECRET_KEY` (secret, `wrangler secret put`), wajib untuk site key sungguhan.
 * - `EMAIL` (binding `send_email`) + `CONTACT_FROM` (var): baru dipasang setelah domain
 *   di-onboard ke Cloudflare Email Service. Tanpa keduanya pesan tetap tersimpan di D1.
 */
import { env } from 'cloudflare:workers';

import { TURNSTILE_TEST_KEYS, type NotificationEmail } from '@allweb/module-contact';

/** Binding/var opsional yang belum tentu ada di wrangler.jsonc setiap environment. */
interface OptionalContactEnv {
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  CONTACT_FROM?: string;
  EMAIL?: SendEmail;
  CONTACT_RATE_LIMIT?: RateLimit;
}

const contactEnv = (): OptionalContactEnv => env;

export function turnstileSiteKey(): string | null {
  const key = contactEnv().TURNSTILE_SITE_KEY?.trim();
  if (!key) return null; // kosong = belum dikonfigurasi
  return key;
}

export function turnstileSecret(): string | null {
  const e = contactEnv();
  const secret = e.TURNSTILE_SECRET_KEY?.trim();
  if (secret) return secret;
  return turnstileSiteKey() === TURNSTILE_TEST_KEYS.siteKeyPass
    ? TURNSTILE_TEST_KEYS.secretPass
    : null;
}

export function contactRateLimiter(): ((key: string) => Promise<boolean>) | undefined {
  const limiter = contactEnv().CONTACT_RATE_LIMIT;
  return limiter ? async (key) => (await limiter.limit({ key })).success : undefined;
}

/** Email notifikasi (form kontak atau live chat). */
type OutgoingEmail = Omit<NotificationEmail, 'replyTo'> & {
  replyTo?: NotificationEmail['replyTo'];
};

export function emailSender(): {
  from: string;
  send: (email: OutgoingEmail) => Promise<unknown>;
} | null {
  const e = contactEnv();
  const from = e.CONTACT_FROM?.trim();
  const binding = e.EMAIL;
  return from && binding ? { from, send: (email) => binding.send(email) } : null;
}

/**
 * Gateway pembayaran (ADR 0036). Gateway sungguhan (Midtrans/Xendit/…) belum dipilih
 * (BLUEPRINT §16 no.3); sementara ada gateway SIMULASI untuk lokal, preview, dan staging:
 * halaman bayar palsu di situs sendiri yang menekan tombol "bayar"/"batal". Tidak pernah
 * aktif di production (lihat `paymentGatewayFor`).
 */
import type { PaymentGateway } from './orders';

export const GATEWAY_IDS = ['fake'] as const;
export type GatewayId = (typeof GATEWAY_IDS)[number];

/** Path halaman bayar simulasi (di bawah /api/ → tidak pernah masuk edge cache). */
export const FAKE_GATEWAY_PATH = '/api/shop/fake-gateway';

export function fakeGateway(origin: string): PaymentGateway {
  return {
    id: 'fake',
    createCheckout({ returnUrl }) {
      const bytes = crypto.getRandomValues(new Uint8Array(12));
      const reference = `fake_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
      const url = new URL(FAKE_GATEWAY_PATH, origin);
      url.searchParams.set('ref', reference);
      url.searchParams.set('return', returnUrl);
      return Promise.resolve({ reference, checkoutUrl: url.href });
    },
  };
}

/** `localhost`/`*.localhost`/127.0.0.1: build lokal & E2E (yang memakai APP_ENV production). */
function isLocalOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

/**
 * Gateway dari konfigurasi environment (`PAYMENT_GATEWAY`). `null` = checkout mati
 * (production sampai gateway sungguhan siap): toko tampil sebagai katalog saja.
 * Gateway simulasi tidak pernah aktif di domain production sungguhan, walaupun variabelnya
 * terisi; build lokal (APP_ENV production di localhost) tetap boleh untuk E2E.
 */
export function paymentGatewayFor(
  config: { gateway: string | undefined; appEnv: string },
  origin: string,
): PaymentGateway | null {
  if (config.gateway !== 'fake') return null;
  return config.appEnv !== 'production' || isLocalOrigin(origin) ? fakeGateway(origin) : null;
}

/** URL kembali dari gateway harus halaman status pesanan di situs yang sama. */
export function safeReturnUrl(raw: string | null, origin: string): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return null;
    return /^(?:\/[a-z]{2})?\/shop\/order\/[0-9a-f-]{36}$/.test(url.pathname) ? url.href : null;
  } catch {
    return null;
  }
}

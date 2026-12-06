/**
 * Konfigurasi checkout toko dari env Worker (ADR 0036).
 *
 * - `PAYMENT_GATEWAY`: `fake` = gateway SIMULASI (lokal, preview, staging). Kosong/tidak ada =
 *   checkout mati, toko tampil sebagai katalog saja. Gateway sungguhan menyusul
 *   (BLUEPRINT §16 no.3).
 * - `APP_ENV=production` tidak pernah memakai gateway simulasi, apa pun isi `PAYMENT_GATEWAY`.
 * - `CHECKOUT_RATE_LIMIT`: maks. 20 pesanan baru / menit per situs + IP.
 */
import { localizePath, type Locale, type ResolvedSite, type ShopNotice } from '@allweb/core';
import {
  CART_COOKIE,
  CART_MAX_AGE,
  parseCart,
  paymentGatewayFor,
  serializeCart,
  shopPath,
  type CartLine,
  type PaymentGateway,
  type ShopRoute,
} from '@allweb/module-shop';
import type { AstroCookies } from 'astro';
import { env as workerEnv } from 'cloudflare:workers';

interface OptionalShopEnv {
  PAYMENT_GATEWAY?: string;
  APP_ENV?: string;
  CHECKOUT_RATE_LIMIT?: RateLimit;
}

const shopEnv = (): OptionalShopEnv => workerEnv;

/** Gateway aktif di environment ini; `null` = checkout mati. */
export function paymentGateway(origin: string): PaymentGateway | null {
  const e = shopEnv();
  return paymentGatewayFor(
    { gateway: e.PAYMENT_GATEWAY?.trim(), appEnv: e.APP_ENV ?? 'production' },
    origin,
  );
}

/** Rate limiter checkout; `undefined` bila binding tidak ada (mis. tes unit). */
export function checkoutRateLimiter(): ((key: string) => Promise<boolean>) | undefined {
  const limiter = shopEnv().CHECKOUT_RATE_LIMIT;
  return limiter ? async (key) => (await limiter.limit({ key })).success : undefined;
}

export const checkoutEnabled = (origin: string): boolean => paymentGateway(origin) !== null;

export const readCart = (cookies: AstroCookies): CartLine[] =>
  parseCart(cookies.get(CART_COOKIE)?.value);

/** Tulis keranjang ke cookie (kosong = hapus). HttpOnly: hanya server yang membacanya. */
export function writeCart(cookies: AstroCookies, lines: readonly CartLine[], url: URL): void {
  if (lines.length === 0) {
    cookies.delete(CART_COOKIE, { path: '/' });
    return;
  }
  cookies.set(CART_COOKIE, serializeCart(lines), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: url.protocol === 'https:',
    maxAge: CART_MAX_AGE,
  });
}

/** Header untuk halaman/endpoint yang berisi data pembeli: jangan pernah di-cache. */
export const PRIVATE_NO_STORE = 'private, no-store';

/** 303 ke halaman lain (pola POST → redirect → GET), tidak pernah di-cache. */
export const seeOther = (location: string): Response =>
  new Response(null, {
    status: 303,
    headers: { location, 'cache-control': PRIVATE_NO_STORE },
  });

/** Bahasa dari field form (harus bahasa aktif situs); selain itu bahasa default. */
export function formLocale(form: FormData, site: ResolvedSite): Locale {
  const raw = form.get('locale');
  return site.enabledLocales.find((l) => l === raw) ?? site.defaultLocale;
}

/** Path toko dalam bahasa pembeli, opsional dengan `?notice=`. */
export function shopHref(
  route: ShopRoute,
  locale: Locale,
  site: ResolvedSite,
  notice?: ShopNotice,
): string {
  const path = localizePath(shopPath(route), locale, site);
  return notice ? `${path}?notice=${notice}` : path;
}

/**
 * Checkout (ADR 0036): data pembeli + keranjang (cookie) → pesanan + sesi bayar di gateway.
 * Harga & stok selalu dibaca ulang dari database; stok dikurangi atomik saat pesanan dibuat.
 * Sukses → 303 ke halaman bayar gateway. Gagal → 303 kembali dengan `?notice=`.
 * Pemeriksaan Origin (anti CSRF) dilakukan Astro (`security.checkOrigin`).
 */
import { readFormLimited } from '@allweb/core';
import { createDb, forSite } from '@allweb/db';
import {
  closeUnpaidOrder,
  expireOverdueOrders,
  placeOrder,
  readShopSettings,
  shopModuleEnabled,
  startPayment,
} from '@allweb/module-shop';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import {
  checkoutRateLimiter,
  formLocale,
  paymentGateway,
  PRIVATE_NO_STORE,
  readCart,
  seeOther,
  shopHref,
  writeCart,
} from '../../../lib/shop-config';

const MAX_BODY_BYTES = 8 * 1024;

const text = (form: FormData, name: string): string => {
  const v = form.get(name);
  return typeof v === 'string' ? v : '';
};

export const POST: APIRoute = async ({ request, locals, cookies, url }) => {
  const { site } = locals;
  const gateway = paymentGateway(url.origin);
  if (!shopModuleEnabled(site) || !gateway) {
    return new Response('Not found', {
      status: 404,
      headers: { 'cache-control': PRIVATE_NO_STORE },
    });
  }
  const form = await readFormLimited(request, MAX_BODY_BYTES);
  if (!form) {
    return new Response('Bad request', {
      status: 400,
      headers: { 'cache-control': PRIVATE_NO_STORE },
    });
  }
  const locale = formLocale(form, site);
  const back = (kind: 'cart' | 'checkout', notice: Parameters<typeof shopHref>[3]) =>
    seeOther(shopHref({ kind }, locale, site, notice));

  const limit = checkoutRateLimiter();
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (limit && !(await limit(`${site.id}:${ip}`))) return back('checkout', 'limited');

  const scope = forSite(createDb(env.DB), site.id);
  const now = new Date();
  // Pesanan lama yang lewat batas bayar dilepas dulu, supaya stoknya bisa dibeli lagi.
  await expireOverdueOrders(scope, now);

  const expected = Number(text(form, 'expectedTotal'));
  const result = await placeOrder(scope, {
    lines: readCart(cookies),
    expectedTotal: Number.isSafeInteger(expected) ? expected : null,
    customer: {
      name: text(form, 'name'),
      email: text(form, 'email'),
      phone: text(form, 'phone'),
      address: text(form, 'address'),
      note: text(form, 'note'),
    },
    locale,
    currency: readShopSettings(site.settings).currency,
    provider: gateway.id,
    now,
  });
  if (!result.ok) {
    if (result.reason === 'invalid') return back('checkout', 'invalid');
    if (result.reason === 'empty') return back('cart', 'empty');
    return back('cart', 'changed');
  }

  const { order, token } = result.value;
  const returnUrl = new URL(shopHref({ kind: 'order', id: order.id }, locale, site), url.origin);
  returnUrl.searchParams.set('t', token);
  try {
    const payment = await startPayment(scope, gateway, result.value, returnUrl.href);
    writeCart(cookies, [], url);
    return seeOther(payment.checkoutUrl ?? returnUrl.href);
  } catch (err) {
    // Gateway gagal: batalkan pesanan (stok kembali) dan minta pembeli mencoba lagi.
    console.error(
      JSON.stringify({
        msg: 'gagal memulai pembayaran',
        site: site.id,
        order: order.id,
        err: String(err),
      }),
    );
    await closeUnpaidOrder(scope, order.id, 'cancelled', new Date());
    return back('checkout', 'error');
  }
};

export const ALL: APIRoute = ({ locals }) =>
  seeOther(shopHref({ kind: 'checkout' }, locals.locale, locals.site));

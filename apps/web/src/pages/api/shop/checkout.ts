/**
 * Checkout (ADR 0036, 0039): data pembeli + metode bayar + keranjang (cookie) → pesanan.
 * Harga & stok selalu dibaca ulang dari database; stok dikurangi atomik saat pesanan dibuat.
 * Sukses: transfer bank/COD → 303 ke halaman status pesanan (berisi rekening & tombol
 * WhatsApp); gateway simulasi → 303 ke halaman bayarnya. Gagal → 303 kembali dengan `?notice=`.
 * Pemeriksaan Origin (anti CSRF) dilakukan Astro (`security.checkOrigin`).
 */
import { readFormLimited, type ResolvedSite } from '@allweb/core';
import { createDb, forSite, type Order, type OrderItem } from '@allweb/db';
import { readContactSettings } from '@allweb/module-contact';
import {
  buildOrderNotificationEmail,
  closeUnpaidOrder,
  expireOverdueOrders,
  isManualMethod,
  paymentWindowMs,
  placeOrder,
  readShopSettings,
  shopModuleEnabled,
  startManualPayment,
  startPayment,
} from '@allweb/module-shop';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { emailSender } from '../../../lib/contact-config';
import {
  checkoutMethods,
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

/**
 * Email "pesanan baru" ke pemilik (ADR 0040) bila email notifikasi sudah dikonfigurasi.
 * Dikirim di latar (`waitUntil`); gagal kirim tidak membatalkan pesanan.
 */
function notifyOwner(
  site: ResolvedSite,
  placed: { order: Order; items: OrderItem[] },
  waitUntil: (p: Promise<unknown>) => void,
): void {
  const sender = emailSender();
  const to = readContactSettings(site.settings).notifyEmail;
  if (!sender || !to) return;
  const email = buildOrderNotificationEmail({
    siteName: site.name,
    from: sender.from,
    to,
    ...placed,
  });
  waitUntil(
    Promise.resolve(sender.send(email)).catch((error: unknown) => {
      console.warn(
        JSON.stringify({
          msg: 'order notify failed',
          site: site.id,
          order: placed.order.id,
          error: String(error),
        }),
      );
    }),
  );
}

const text = (form: FormData, name: string): string => {
  const v = form.get(name);
  return typeof v === 'string' ? v : '';
};

export const POST: APIRoute = async ({ request, locals, cookies, url }) => {
  const { site } = locals;
  const methods = checkoutMethods(site, url.origin);
  if (!shopModuleEnabled(site) || methods.length === 0) {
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

  // Metode harus salah satu yang tersedia; kosong (form lama) → yang pertama.
  const rawMethod = text(form, 'method');
  const method = rawMethod === '' ? methods[0] : methods.find((m) => m === rawMethod);
  const gateway = method === 'fake' ? paymentGateway(url.origin) : null;
  if (!method || (method === 'fake' && !gateway)) return back('checkout', 'invalid');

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
    provider: gateway?.id ?? method,
    now,
    paymentWindowMs: paymentWindowMs(method, site.settings),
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
    const waitUntil = (p: Promise<unknown>) => {
      locals.cfContext.waitUntil(p);
    };
    if (isManualMethod(method)) {
      await startManualPayment(scope, order, method);
      writeCart(cookies, [], url);
      notifyOwner(site, result.value, waitUntil);
      return seeOther(returnUrl.href);
    }
    if (!gateway) throw new Error(`metode tanpa gateway: ${method}`);
    const payment = await startPayment(scope, gateway, result.value, returnUrl.href);
    writeCart(cookies, [], url);
    notifyOwner(site, result.value, waitUntil);
    return seeOther(payment.checkoutUrl ?? returnUrl.href);
  } catch (err) {
    // Gateway gagal: batalkan pesanan (stok kembali) dan minta pembeli mencoba lagi.
    console.error(
      JSON.stringify({
        msg: 'gagal memulai pembayaran',
        method,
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

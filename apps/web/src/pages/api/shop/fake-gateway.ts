/**
 * Gateway pembayaran SIMULASI (ADR 0036): pengganti halaman bayar Midtrans/Xendit/… selama
 * gateway sungguhan belum dipilih (BLUEPRINT §16 no.3). Hanya aktif bila
 * `PAYMENT_GATEWAY=fake` dan bukan production (`paymentGatewayFor`). Tidak ada uang sungguhan.
 *
 * GET  ?ref=&return=  → halaman dengan tombol "Bayar" dan "Batalkan".
 * POST (ref, return, decision) → tandai lunas / batalkan, lalu 303 ke halaman status pesanan.
 */
import { readFormLimited } from '@allweb/core';
import { createDb, forSite } from '@allweb/db';
import {
  closeUnpaidOrder,
  formatPrice,
  getPaymentByReference,
  markPaymentPaid,
  safeReturnUrl,
  shopPath,
} from '@allweb/module-shop';
import type { APIRoute, APIContext } from 'astro';
import { env } from 'cloudflare:workers';

import { paymentGateway, PRIVATE_NO_STORE, seeOther } from '../../../lib/shop-config';

const REF = /^fake_[0-9a-f]{24}$/;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`);

const plain = (status: number, body: string) =>
  new Response(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': PRIVATE_NO_STORE },
  });

async function load(ctx: APIContext, ref: string | null) {
  if (paymentGateway(ctx.url.origin)?.id !== 'fake' || !ref || !REF.test(ref)) return null;
  const scope = forSite(createDb(env.DB), ctx.locals.site.id);
  const found = await getPaymentByReference(scope, 'fake', ref);
  return found ? { scope, ...found } : null;
}

export const GET: APIRoute = async (ctx) => {
  const ref = ctx.url.searchParams.get('ref');
  const found = await load(ctx, ref);
  if (!found || !ref) return plain(404, 'Not found');
  const { order, payment } = found;
  const back =
    safeReturnUrl(ctx.url.searchParams.get('return'), ctx.url.origin) ??
    shopPath({ kind: 'index', page: 1 });
  const open = order.status === 'pending_payment' && payment.status === 'pending';
  const amount = formatPrice(payment.amount, 'IDR', 'id');
  const hidden = `<input type="hidden" name="ref" value="${escapeHtml(ref)}"><input type="hidden" name="return" value="${escapeHtml(back)}">`;
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Gateway pembayaran SIMULASI</title>
</head>
<body>
<main data-testid="fake-gateway">
<p><strong>SIMULASI — tidak ada uang sungguhan.</strong> Halaman ini menggantikan halaman bayar gateway (Midtrans/Xendit) untuk uji coba.</p>
<h1>Pesanan ${escapeHtml(order.number)}</h1>
<p>Jumlah: <strong data-testid="fake-amount">${escapeHtml(amount)}</strong></p>
${
  open
    ? `<form method="post"><input type="hidden" name="decision" value="pay">${hidden}<button type="submit">Bayar (simulasi)</button></form>
<form method="post"><input type="hidden" name="decision" value="cancel">${hidden}<button type="submit">Batalkan pesanan</button></form>`
    : `<p>Sesi bayar ini sudah selesai.</p>`
}
<p><a href="${escapeHtml(back)}">Kembali ke halaman pesanan</a></p>
</main>
</body>
</html>`;
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': PRIVATE_NO_STORE,
      'content-security-policy': "default-src 'none'; form-action 'self'; base-uri 'none'",
      'x-robots-tag': 'noindex, nofollow',
    },
  });
};

export const POST: APIRoute = async (ctx) => {
  const form = await readFormLimited(ctx.request, 2048);
  const ref = form?.get('ref');
  const found = await load(ctx, typeof ref === 'string' ? ref : null);
  if (!form || !found || typeof ref !== 'string') return plain(404, 'Not found');
  const { scope, order, payment } = found;
  const now = new Date();
  const decision = form.get('decision');
  if (decision === 'pay') {
    await markPaymentPaid(scope, { provider: 'fake', reference: ref, amount: payment.amount, now });
  } else if (decision === 'cancel') {
    await closeUnpaidOrder(scope, order.id, 'cancelled', now);
  } else {
    return plain(400, 'Bad request');
  }
  const back = form.get('return');
  return seeOther(
    safeReturnUrl(typeof back === 'string' ? back : null, ctx.url.origin) ??
      shopPath({ kind: 'index', page: 1 }),
  );
};

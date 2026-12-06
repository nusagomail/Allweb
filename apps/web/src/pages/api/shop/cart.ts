/**
 * Ubah isi keranjang (ADR 0036): tambah, ubah jumlah, hapus. Keranjang ada di cookie pembeli,
 * jadi endpoint ini tidak menulis database. POST → 303 ke halaman keranjang.
 * Pemeriksaan Origin (anti CSRF) dilakukan Astro (`security.checkOrigin`).
 */
import { readFormLimited } from '@allweb/core';
import { applyCartAction, cartActionSchema, shopModuleEnabled } from '@allweb/module-shop';
import type { APIRoute } from 'astro';

import {
  checkoutMethods,
  formLocale,
  PRIVATE_NO_STORE,
  readCart,
  seeOther,
  shopHref,
  writeCart,
} from '../../../lib/shop-config';

const MAX_BODY_BYTES = 4 * 1024;

const notFound = () =>
  new Response('Not found', { status: 404, headers: { 'cache-control': PRIVATE_NO_STORE } });

export const POST: APIRoute = async ({ request, locals, cookies, url }) => {
  const { site } = locals;
  if (!shopModuleEnabled(site) || checkoutMethods(site, url.origin).length === 0) return notFound();
  const form = await readFormLimited(request, MAX_BODY_BYTES);
  if (!form) {
    return new Response('Bad request', {
      status: 400,
      headers: { 'cache-control': PRIVATE_NO_STORE },
    });
  }
  const locale = formLocale(form, site);
  const action = cartActionSchema.safeParse({
    kind: form.get('action'),
    variantId: form.get('variantId') ?? undefined,
    quantity: form.get('quantity') ?? undefined,
  });
  if (!action.success) return seeOther(shopHref({ kind: 'cart' }, locale, site, 'error'));
  writeCart(cookies, applyCartAction(readCart(cookies), action.data), url);
  return seeOther(shopHref({ kind: 'cart' }, locale, site));
};

export const ALL: APIRoute = ({ locals }) =>
  seeOther(shopHref({ kind: 'cart' }, locals.locale, locals.site));

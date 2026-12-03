/**
 * Endpoint form kontak (satu-satunya penulisan dari `apps/web`, BLUEPRINT §11).
 * Pola POST → 303 redirect → GET: hasil ditampilkan di halaman asal lewat `?contact=`.
 * Pemeriksaan Origin (anti CSRF) sudah dilakukan Astro (`security.checkOrigin`).
 */
import { createDb, forSite } from '@allweb/db';
import { contactRedirectPath, readContactSettings, submitContact } from '@allweb/module-contact';
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { contactRateLimiter, emailSender, turnstileSecret } from '../../lib/contact-config';

const MAX_BODY_BYTES = 16 * 1024;

const redirect = (location: string): Response =>
  new Response(null, { status: 303, headers: { location, 'cache-control': 'no-store' } });

export const POST: APIRoute = async ({ request, locals, url }) => {
  const { site } = locals;
  const type = request.headers.get('content-type') ?? '';
  const length = Number(request.headers.get('content-length') ?? '0');
  if (
    !/^(application\/x-www-form-urlencoded|multipart\/form-data)/i.test(type) ||
    length > MAX_BODY_BYTES
  ) {
    return new Response('Bad request', { status: 400, headers: { 'cache-control': 'no-store' } });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response('Bad request', { status: 400, headers: { 'cache-control': 'no-store' } });
  }

  const sender = emailSender();
  const notifyTo = readContactSettings(site.settings).notifyEmail;
  const result = await submitContact(form, {
    scope: forSite(createDb(env.DB), site.id),
    siteId: site.id,
    site: { name: site.name },
    turnstileSecret: turnstileSecret(),
    remoteIp: request.headers.get('cf-connecting-ip'),
    rateLimit: contactRateLimiter(),
    notifier:
      sender && notifyTo
        ? { from: sender.from, to: notifyTo, send: (email) => sender.send(email) }
        : null,
    defer: (task) => {
      locals.cfContext.waitUntil(task);
    },
    origin: url.origin,
    log: (msg, data) => {
      console.warn(JSON.stringify({ msg, site: site.id, ...data }));
    },
  });
  return redirect(contactRedirectPath(result));
};

// Selain POST: arahkan pengunjung kembali ke beranda.
export const ALL: APIRoute = () => redirect('/');

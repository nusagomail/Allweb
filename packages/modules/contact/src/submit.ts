/**
 * Alur kirim form kontak (Fase 1 tugas 7): honeypot → rate limit → validasi Zod →
 * Turnstile → simpan D1 → email pemberitahuan (tidak memblokir jawaban ke pengunjung).
 * Tanpa ketergantungan ke Astro, supaya bisa dites dengan D1 sungguhan.
 */
import type { ContactFormStatus } from '@allweb/blocks';
import { contactMessages, newId, type SiteScope } from '@allweb/db';

import { parseContactForm, type ContactTarget } from './form';
import { buildNotificationEmail, type NotificationEmail } from './notify';
import { verifyTurnstile } from './turnstile';

/** Hasil yang ditampilkan ke pengunjung (lewat query `?contact=`). */
export type ContactStatus = ContactFormStatus;

export interface ContactDeps {
  scope: SiteScope;
  site: { name: string };
  /** Secret Turnstile. `null` = belum dikonfigurasi → form ditolak dengan `unavailable`. */
  turnstileSecret: string | null;
  /** IP pengunjung; hanya untuk rate limit & Turnstile, tidak disimpan. */
  remoteIp: string | null;
  /** `true` = boleh lanjut. Tidak ada limiter = tidak dibatasi (mis. tes). */
  rateLimit?: ((key: string) => Promise<boolean>) | undefined;
  verify?: typeof verifyTurnstile | undefined;
  /** Pengirim email; `null` bila notifikasi belum disiapkan (pesan tetap tersimpan). */
  notifier: {
    from: string;
    to: string;
    send: (email: NotificationEmail) => Promise<unknown>;
  } | null;
  /** Untuk pekerjaan setelah respons dikirim (ctx.waitUntil). */
  defer: (task: Promise<unknown>) => void;
  /** Origin situs, untuk tautan halaman di email. */
  origin: string;
  siteId: string;
  log?: ((msg: string, data?: Record<string, unknown>) => void) | undefined;
}

export interface ContactResult {
  status: ContactStatus;
  target: ContactTarget;
  /** Id pesan tersimpan (hanya bila `sent` dan bukan bot). */
  id?: string;
}

export async function submitContact(form: FormData, deps: ContactDeps): Promise<ContactResult> {
  const parsed = parseContactForm(form);
  const { target } = parsed;
  // Bot dibiarkan mengira berhasil, supaya tidak mencoba cara lain.
  if (parsed.kind === 'bot') return { status: 'sent', target };

  if (deps.rateLimit) {
    const allowed = await deps.rateLimit(`${deps.siteId}:${deps.remoteIp ?? 'unknown'}`);
    if (!allowed) return { status: 'busy', target };
  }
  if (!deps.turnstileSecret) return { status: 'unavailable', target };
  if (parsed.kind === 'invalid') return { status: 'invalid', target };
  if (parsed.kind === 'captcha') return { status: 'captcha', target };

  const { data } = parsed;
  const human = await (deps.verify ?? verifyTurnstile)({
    secret: deps.turnstileSecret,
    token: data.turnstileToken,
    remoteIp: deps.remoteIp ?? undefined,
  });
  if (!human) return { status: 'captcha', target };

  const id = newId();
  try {
    await deps.scope.insert(contactMessages, {
      id,
      name: data.name,
      email: data.email,
      phone: data.phone ?? null,
      message: data.message,
      meta: { locale: data.locale, page: target.returnTo },
    });
  } catch (err) {
    deps.log?.('contact: gagal menyimpan pesan', { error: String(err) });
    return { status: 'error', target };
  }

  const notifier = deps.notifier;
  if (notifier) {
    const email = buildNotificationEmail({
      siteName: deps.site.name,
      from: notifier.from,
      to: notifier.to,
      message: data,
      pageUrl: new URL(target.returnTo, deps.origin).href,
    });
    deps.defer(
      notifier.send(email).catch((err: unknown) => {
        // Pesan sudah aman di D1 (inbox admin); email hanya pemberitahuan.
        deps.log?.('contact: email notifikasi gagal', { id, error: String(err) });
      }),
    );
  }
  return { status: 'sent', target, id };
}

/** URL tujuan setelah kirim (pola POST → redirect → GET). */
export function contactRedirectPath(result: ContactResult): string {
  const params = new URLSearchParams({ contact: result.status });
  if (result.target.formId) params.set('form', result.target.formId);
  const hash = result.target.formId ? `#${result.target.formId}` : '';
  return `${result.target.returnTo}?${params.toString()}${hash}`;
}

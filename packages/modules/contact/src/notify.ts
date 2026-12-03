/**
 * Email pemberitahuan "ada pesan baru" ke pemilik situs, lewat Cloudflare Email Service
 * (binding `send_email`, ADR 0009). Isi pesan pengunjung tidak pernah dirender sebagai HTML.
 */
import { z } from 'zod';

import type { ContactSubmission } from './form';

/** `sites.settings.contact`: diatur per situs (nanti lewat admin, tugas 15). */
export const contactSettingsSchema = z.object({
  /** Alamat penerima pemberitahuan. Harus alamat tujuan terverifikasi di Email Routing. */
  notifyEmail: z.email().max(254).optional(),
});
export type ContactSettings = z.infer<typeof contactSettingsSchema>;

export function readContactSettings(settings: Record<string, unknown>): ContactSettings {
  const parsed = contactSettingsSchema.safeParse(settings['contact']);
  return parsed.success ? parsed.data : {};
}

export interface NotificationEmail {
  from: { name: string; email: string };
  to: string;
  replyTo: { name: string; email: string };
  subject: string;
  text: string;
  html: string;
}

export interface NotificationInput {
  siteName: string;
  /** Alamat pengirim di domain yang sudah di-onboard ke Email Service. */
  from: string;
  to: string;
  message: Pick<ContactSubmission, 'name' | 'email' | 'phone' | 'message' | 'locale'>;
  /** URL halaman tempat form dikirim. */
  pageUrl: string;
}

/** Satu baris, tanpa karakter kontrol (mencegah header injection di subjek/nama). */
const oneLine = (s: string, max: number): string =>
  s
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .trim()
    .slice(0, max);

const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function buildNotificationEmail(input: NotificationInput): NotificationEmail {
  const { message: m } = input;
  const site = oneLine(input.siteName, 120);
  const name = oneLine(m.name, 120);
  const rows: [string, string][] = [
    ['Nama', name],
    ['Email', m.email],
    ...(m.phone ? ([['Telepon', oneLine(m.phone, 40)]] as [string, string][]) : []),
    ['Bahasa', m.locale],
    ['Halaman', input.pageUrl],
  ];

  const text = [
    `Pesan baru dari form kontak ${site}.`,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    m.message,
    '',
    '--',
    'Balas email ini untuk menjawab pengirim.',
  ].join('\n');

  const html = [
    `<p>Pesan baru dari form kontak <strong>${escapeHtml(site)}</strong>.</p>`,
    '<table>',
    ...rows.map(
      ([k, v]) => `<tr><th align="left">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`,
    ),
    '</table>',
    `<p style="white-space:pre-wrap">${escapeHtml(m.message)}</p>`,
    '<p>Balas email ini untuk menjawab pengirim.</p>',
  ].join('');

  return {
    from: { name: site, email: input.from },
    to: input.to,
    replyTo: { name, email: m.email },
    subject: oneLine(`[${site}] Pesan baru dari ${name}`, 200),
    text,
    html,
  };
}

import { z } from 'zod';

/** Teks satu baris (judul, label). Dipangkas, tanpa baris baru. */
export const shortText = (max = 200) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\r\n]*$/, 'Tidak boleh berisi baris baru');

/** Teks polos panjang (boleh beberapa paragraf, dipisah baris kosong). */
export const longText = (max = 2000) => z.string().trim().min(1).max(max);

/**
 * Tautan yang aman: path situs (`/…`, bukan `//`), `#anchor`, http(s), mailto, tel.
 * `javascript:`, `data:` dan sejenisnya ditolak.
 */
export const hrefSchema = z.union([
  z
    .string()
    .max(2000)
    .regex(/^\/(?![/\\])[^\s\\]*$/, 'Path harus diawali /'),
  z.string().regex(/^#[A-Za-z][\w-]{0,99}$/, 'Anchor tidak valid'),
  z.url({ protocol: /^https?$/ }).max(2000),
  z
    .string()
    .max(320)
    .regex(/^mailto:[^\s<>"]+$/),
  z
    .string()
    .max(40)
    .regex(/^tel:\+?[\d\s()-]+$/),
]);

/** Referensi gambar dari media library. `alt` mengganti alt bawaan media bila diisi. */
export const imageRefSchema = z.strictObject({
  mediaId: z.uuid(),
  alt: z.string().trim().max(300).optional(),
});
export type ImageRef = z.infer<typeof imageRefSchema>;

/** Gambar galeri: referensi gambar + keterangan opsional (tampil di bawah & di tampilan besar). */
export const galleryImageSchema = z.strictObject({
  ...imageRefSchema.shape,
  caption: shortText(300).optional(),
});

/** Referensi video dari media library (MP4/WebM di R2, ADR 0024). */
export const videoRefSchema = z.strictObject({ mediaId: z.uuid() });

export const actionSchema = z.strictObject({
  label: shortText(80),
  href: hrefSchema,
  style: z.enum(['primary', 'secondary']).default('primary'),
});
export type Action = z.infer<typeof actionSchema>;

/** Untuk link keluar situs (http/https absolut). */
export const isExternalHref = (href: string) => /^https?:/i.test(href);

/** Endpoint form kontak (`@allweb/module-contact`, ADR 0009). */
export const CONTACT_FORM_ACTION = '/api/contact';

/** Hasil kirim form kontak, dibawa kembali ke halaman lewat `?contact=`. */
export const CONTACT_FORM_STATUSES = [
  'sent',
  'invalid',
  'captcha',
  'busy',
  'unavailable',
  'error',
] as const;
export type ContactFormStatus = (typeof CONTACT_FORM_STATUSES)[number];

export function isContactFormStatus(v: unknown): v is ContactFormStatus {
  return typeof v === 'string' && (CONTACT_FORM_STATUSES as readonly string[]).includes(v);
}

/**
 * Membaca & memvalidasi kiriman form kontak publik (BLUEPRINT §11: endpoint tervalidasi Zod).
 * Field form harus sama dengan komponen blok `contact_form` di tema.
 */
import { contactMessageInputSchema, localeSchema } from '@allweb/db';
import { z } from 'zod';

/** Nama field form. Dipakai tema saat merender dan endpoint saat membaca. */
export const CONTACT_FIELDS = {
  name: 'name',
  email: 'email',
  phone: 'phone',
  message: 'message',
  /** Jebakan bot: disembunyikan dari manusia, harus tetap kosong. */
  honeypot: 'website',
  /** Path halaman asal (beserta prefix bahasa), tujuan kembali setelah kirim. */
  returnTo: 'return_to',
  /** Id blok form, supaya pesan status muncul di form yang benar. */
  formId: 'form_id',
  locale: 'locale',
  /** Token yang diisi otomatis oleh widget Turnstile. */
  turnstile: 'cf-turnstile-response',
} as const;

/** Path internal yang aman sebagai tujuan redirect (bukan `//host`, bukan URL penuh). */
const returnToSchema = z
  .string()
  .max(300)
  .regex(/^\/(?!\/)[A-Za-z0-9\-._~/%]*$/);
const formIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

const emptyToUndefined = (v: unknown): unknown =>
  typeof v === 'string' && v.trim() === '' ? undefined : v;

const submissionSchema = contactMessageInputSchema.extend({
  phone: z.preprocess(emptyToUndefined, contactMessageInputSchema.shape.phone),
  locale: localeSchema,
  turnstileToken: z.string().min(1).max(2048),
});

export type ContactSubmission = z.infer<typeof submissionSchema>;

/** Tujuan kembali; selalu bisa dipakai walau isi form tidak valid. */
export interface ContactTarget {
  returnTo: string;
  formId: string | null;
}

export type ParsedContactForm =
  | { kind: 'ok'; target: ContactTarget; data: ContactSubmission }
  /** Honeypot terisi: perlakukan seolah berhasil, tapi jangan simpan apa pun. */
  | { kind: 'bot'; target: ContactTarget }
  | { kind: 'invalid'; target: ContactTarget; fields: string[] }
  /** Token Turnstile tidak ada (widget belum selesai / JS mati). */
  | { kind: 'captcha'; target: ContactTarget };

const text = (form: FormData, name: string): unknown => {
  const v = form.get(name);
  return typeof v === 'string' ? v : undefined;
};

export function readContactTarget(form: FormData): ContactTarget {
  const returnTo = returnToSchema.safeParse(text(form, CONTACT_FIELDS.returnTo));
  const formId = formIdSchema.safeParse(text(form, CONTACT_FIELDS.formId));
  return {
    returnTo: returnTo.success ? returnTo.data : '/',
    formId: formId.success ? formId.data : null,
  };
}

export function parseContactForm(form: FormData): ParsedContactForm {
  const target = readContactTarget(form);
  const honeypot = text(form, CONTACT_FIELDS.honeypot);
  if (typeof honeypot === 'string' && honeypot.trim() !== '') return { kind: 'bot', target };

  const result = submissionSchema.safeParse({
    name: text(form, CONTACT_FIELDS.name),
    email: text(form, CONTACT_FIELDS.email),
    phone: text(form, CONTACT_FIELDS.phone),
    message: text(form, CONTACT_FIELDS.message),
    locale: text(form, CONTACT_FIELDS.locale),
    turnstileToken: text(form, CONTACT_FIELDS.turnstile),
  });
  if (result.success) return { kind: 'ok', target, data: result.data };

  const fields = [...new Set(result.error.issues.map((i) => String(i.path[0])))];
  if (fields.length === 1 && fields[0] === 'turnstileToken') return { kind: 'captcha', target };
  return { kind: 'invalid', target, fields: fields.filter((f) => f !== 'turnstileToken') };
}

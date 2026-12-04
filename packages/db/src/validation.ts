import { z } from 'zod';

import { CONTACT_STATUSES, LOCALES, REDIRECT_CODES, SITE_STATUSES } from './schema';
import { siteIdSchema } from './ids';

/** Hostname: lowercase, tanpa port/skema/titik di akhir, label DNS valid. */
export const hostnameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .regex(
    /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$|^localhost$/,
    'Hostname tidak valid',
  );

export const localeSchema = z.enum(LOCALES);

export const siteSlugSchema = z
  .string()
  .min(2)
  .max(63)
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'Slug hanya boleh huruf kecil, angka, dan tanda hubung');

export const createSiteInputSchema = z
  .object({
    slug: siteSlugSchema,
    name: z.string().trim().min(1).max(120),
    themeSlug: siteSlugSchema.or(z.literal('_base')).default('_base'),
    defaultLocale: localeSchema.default('id'),
    enabledLocales: z.array(localeSchema).min(1).default(['id', 'en']),
    status: z.enum(SITE_STATUSES).default('draft'),
  })
  .refine((v) => v.enabledLocales.includes(v.defaultLocale), {
    error: 'defaultLocale harus termasuk dalam enabledLocales',
    path: ['defaultLocale'],
  });

export type CreateSiteInput = z.input<typeof createSiteInputSchema>;

/**
 * Perubahan situs dari admin (ADR 0017). Semua field opsional; `settings` & `modules`
 * menggantikan isi lama seluruhnya (pemanggil yang menggabungkan). Slug tidak bisa diubah.
 */
export const updateSiteInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    themeSlug: siteSlugSchema.or(z.literal('_base')),
    defaultLocale: localeSchema,
    enabledLocales: z
      .array(localeSchema)
      .min(1, 'Minimal satu bahasa aktif')
      .refine((l) => new Set(l).size === l.length, 'Bahasa ganda'),
    status: z.enum(SITE_STATUSES),
    settings: z.record(z.string(), z.unknown()),
    modules: z.record(z.string(), z.boolean()),
  })
  .partial()
  .refine(
    (v) => !v.enabledLocales || !v.defaultLocale || v.enabledLocales.includes(v.defaultLocale),
    { error: 'Bahasa utama harus termasuk bahasa aktif', path: ['defaultLocale'] },
  );
export type UpdateSiteInput = z.input<typeof updateSiteInputSchema>;

// ---- Konten (Fase 1 tugas 2) -------------------------------------------------

/** Slug konten (halaman, artikel, kategori, tag): huruf kecil, angka, tanda hubung. */
export const contentSlugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug hanya boleh huruf kecil, angka, dan tanda hubung');

/** Teks multi-bahasa { id?, en? }, minimal satu bahasa terisi. */
export const localizedTextSchema = z
  .partialRecord(localeSchema, z.string().trim().min(1).max(500))
  .refine((v) => Object.keys(v).length > 0, { error: 'Isi minimal satu bahasa' });

/** Path internal situs: diawali '/', tanpa skema/host, tanpa '//' (cegah open redirect). */
export const sitePathSchema = z
  .string()
  .trim()
  .max(2000)
  .regex(/^\/(?!\/)[^\s\\]*$/, 'Path harus diawali / dan tanpa spasi');

const hrefSchema = z.union([
  sitePathSchema,
  z.url({ protocol: /^https?$/ }),
  z.string().regex(/^(mailto|tel):\S+$/),
]);

export interface NavItemInput {
  label: string;
  href: string;
  children?: NavItemInput[] | undefined;
}
const navItemBase = z.strictObject({ label: z.string().trim().min(1).max(80), href: hrefSchema });
/** Menu maksimal 2 tingkat. */
export const navItemsSchema: z.ZodType<NavItemInput[]> = z
  .array(navItemBase.extend({ children: z.array(navItemBase).max(20).optional() }))
  .max(20);

export const faqSchema = z
  .array(
    z.object({
      question: z.string().trim().min(1).max(300),
      answer: z.string().trim().min(1).max(3000),
    }),
  )
  .max(30);

export const authorLinksSchema = z
  .array(
    z.object({ label: z.string().trim().min(1).max(60), url: z.url({ protocol: /^https?$/ }) }),
  )
  .max(10);

export const redirectInputSchema = z
  .object({
    fromPath: sitePathSchema,
    toPath: z.union([sitePathSchema, z.url({ protocol: /^https$/ })]),
    code: z.union(REDIRECT_CODES.map((c) => z.literal(c))).default(301),
  })
  .refine((v) => v.fromPath !== v.toPath, {
    error: 'Redirect ke dirinya sendiri',
    path: ['toPath'],
  });

/** Input form kontak publik (BLUEPRINT §11: semua input publik divalidasi Zod). */
export const contactMessageInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email().max(254),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{6,25}$/, 'Nomor telepon tidak valid')
    .optional(),
  message: z.string().trim().min(1).max(5000),
});

export const contactStatusSchema = z.enum(CONTACT_STATUSES);

/**
 * Satu baris audit log (BLUEPRINT §11: setiap perubahan di admin dicatat).
 * `action` berbentuk `entitas.kata-kerja`, mis. `page.publish`, `site.create`.
 */
export const auditInputSchema = z.object({
  actor: z.email().max(254),
  siteId: siteIdSchema.nullable(),
  action: z
    .string()
    .regex(/^[a-z][a-z_]*\.[a-z][a-z_]*$/, 'Format aksi: entitas.kata_kerja')
    .max(64),
  entity: z
    .string()
    .regex(/^[a-z][a-z_]*$/)
    .max(40),
  entityId: z.string().min(1).max(128).nullable().default(null),
  diff: z.record(z.string(), z.unknown()).default({}),
});
export type AuditInput = z.input<typeof auditInputSchema>;

// ---- Media library (ADR 0023) ------------------------------------------------

/** Folder media: kosong (akar) atau segmen huruf kecil/angka/tanda hubung, maks 3 tingkat. */
export const mediaFolderSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .regex(
    /^(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,2})?$/,
    'Folder hanya huruf kecil, angka, tanda hubung, dan "/" (maks 3 tingkat)',
  );

const percentSchema = z.coerce.number().int().min(0).max(100);

/** Ubah data media dari admin: nama, folder, alt per bahasa (boleh kosong), titik fokus. */
export const mediaUpdateSchema = z.strictObject({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(200),
  folder: mediaFolderSchema,
  alt: z.partialRecord(localeSchema, z.string().trim().max(500)),
  focalX: percentSchema,
  focalY: percentSchema,
});
export type MediaUpdateInput = z.infer<typeof mediaUpdateSchema>;

/** Satu versi ukuran gambar (WebP) dari browser admin. */
export const mediaVariantSchema = z.strictObject({
  width: z.number().int().min(1).max(4096),
  height: z.number().int().min(1).max(4096),
  r2Key: z.string().min(1).max(512),
  size: z.number().int().min(1),
});

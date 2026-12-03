import { z } from 'zod';

import { SITE_STATUSES } from './schema';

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

export const localeSchema = z.enum(['id', 'en']);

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

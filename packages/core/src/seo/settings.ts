/**
 * Pengaturan SEO per situs: `sites.settings.seo` (diisi lewat admin, tugas 15).
 * Selalu dibaca lewat Zod; isian rusak diabaikan, bukan membuat halaman error.
 */
import { localeSchema } from '@allweb/db';
import { z } from 'zod';

/**
 * Kebijakan robot AI (BLUEPRINT §9, keputusan pemilik 2026-12-03 → ADR 0010).
 * - `selective` (default): robot AI pencari/pengutip boleh, robot pelatih model dilarang.
 * - `allow`: semua boleh. `block`: semua robot AI dilarang (mesin pencari biasa tetap boleh).
 */
export const AI_BOT_POLICIES = ['selective', 'allow', 'block'] as const;
export type AiBotPolicy = (typeof AI_BOT_POLICIES)[number];

const nonEmpty = (max: number) => z.string().trim().min(1).max(max);

export const seoSettingsSchema = z.object({
  /** Deskripsi default situs per bahasa (dipakai bila halaman tidak punya deskripsi). */
  description: z.partialRecord(localeSchema, nonEmpty(300)).optional(),
  aiBots: z.enum(AI_BOT_POLICIES).optional(),
  /** Data organisasi untuk JSON-LD. `LocalBusiness` untuk usaha dengan lokasi fisik. */
  organization: z
    .object({
      type: z.enum(['Organization', 'LocalBusiness']).optional(),
      legalName: nonEmpty(200).optional(),
      logoMediaId: z.uuid().optional(),
      telephone: nonEmpty(40).optional(),
      email: z.email().optional(),
      address: nonEmpty(300).optional(),
      sameAs: z
        .array(z.url({ protocol: /^https$/ }))
        .max(10)
        .optional(),
    })
    .optional(),
});
export type SeoSettings = z.infer<typeof seoSettingsSchema>;

export function readSeoSettings(settings: Record<string, unknown>): SeoSettings {
  const parsed = seoSettingsSchema.safeParse(settings['seo']);
  return parsed.success ? parsed.data : {};
}

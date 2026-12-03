import { z } from 'zod';

/**
 * ID situs (tenant). Tipe "branded" supaya string sembarang tidak bisa dipakai
 * sebagai siteId tanpa melewati validasi atau berasal dari database.
 */
export type SiteId = string & { readonly __brand: 'SiteId' };

export const siteIdSchema = z.uuid().transform((value) => value as SiteId);

/** Validasi input eksternal menjadi SiteId (melempar ZodError jika tidak valid). */
export function toSiteId(value: unknown): SiteId {
  return siteIdSchema.parse(value);
}

export function newId(): string {
  return crypto.randomUUID();
}

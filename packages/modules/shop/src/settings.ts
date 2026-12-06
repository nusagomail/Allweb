/**
 * Pengaturan toko per situs (`sites.settings.shop`) & saklar modul (`sites.modules.shop`).
 * Mata uang dibatasi ke daftar yang didukung payment gateway; saat ini hanya IDR (ADR 0034).
 */
import { z } from 'zod';

export const CURRENCIES = ['IDR'] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Jumlah digit desimal yang ditampilkan per mata uang (harga disimpan dalam satuan ini). */
export const CURRENCY_DIGITS: Record<Currency, number> = { IDR: 0 };

export const shopSettingsSchema = z.object({
  currency: z.enum(CURRENCIES).default('IDR'),
});
export type ShopSettings = z.infer<typeof shopSettingsSchema>;

/** Baca pengaturan toko dari `sites.settings`; isian rusak → bawaan (IDR). */
export function readShopSettings(settings: unknown): ShopSettings {
  const raw =
    settings && typeof settings === 'object' ? (settings as Record<string, unknown>)['shop'] : {};
  const parsed = shopSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : { currency: 'IDR' };
}

export function shopModuleEnabled(site: { modules: Record<string, unknown> }): boolean {
  return site.modules['shop'] === true;
}

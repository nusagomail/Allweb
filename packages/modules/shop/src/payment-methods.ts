/**
 * Metode pembayaran manual (ADR 0039): transfer bank & bayar di tempat (COD), konfirmasi
 * lewat WhatsApp, admin menandai lunas. Pengaturan per situs di `sites.settings.shop.payment`.
 * Tidak ada uang yang lewat server kita: pembeli mentransfer langsung ke rekening pemilik.
 */
import { oneLine, zodIssues, type FieldIssue } from '@allweb/core';
import { z } from 'zod';

import { ORDER_PAYMENT_WINDOW_MS } from './orders';

/** Metode yang bisa dipilih pembeli. `fake` = gateway simulasi (bukan production). */
export const PAYMENT_METHODS = ['bank_transfer', 'cod', 'fake'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type ManualMethod = Exclude<PaymentMethod, 'fake'>;

export const isPaymentMethod = (v: unknown): v is PaymentMethod =>
  PAYMENT_METHODS.some((m) => m === v);
export const isManualMethod = (v: unknown): v is ManualMethod =>
  v === 'bank_transfer' || v === 'cod';

export const MAX_BANK_ACCOUNTS = 3;

export const bankAccountSchema = z.object({
  bank: oneLine(60).min(2, 'Nama bank wajib diisi'),
  number: z
    .string()
    .trim()
    .regex(/^[0-9][0-9 .-]{3,29}$/, 'Nomor rekening: angka saja (boleh spasi atau tanda -)'),
  holder: oneLine(100).min(2, 'Nama pemilik rekening wajib diisi'),
});
export type BankAccount = z.infer<typeof bankAccountSchema>;

const WHATSAPP_RE = /^[1-9]\d{7,14}$/;

export const paymentSettingsSchema = z
  .object({
    /** Nomor WhatsApp konfirmasi, format internasional tanpa '+' (mis. 6281234567890). */
    whatsapp: z
      .string()
      .regex(WHATSAPP_RE, 'Nomor WhatsApp: angka dengan kode negara, mis. 6281234567890')
      .optional(),
    bankTransfer: z
      .object({
        enabled: z.boolean().default(false),
        accounts: z.array(bankAccountSchema).max(MAX_BANK_ACCOUNTS).default([]),
        /** Batas waktu transfer (jam); lewat dari ini pesanan kedaluwarsa & stok kembali. */
        hours: z.number().int().min(1).max(168).default(24),
      })
      .default({ enabled: false, accounts: [], hours: 24 }),
    cod: z.object({ enabled: z.boolean().default(false) }).default({ enabled: false }),
  })
  .superRefine((v, ctx) => {
    if (v.bankTransfer.enabled && v.bankTransfer.accounts.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['bankTransfer', 'accounts'],
        message: 'Isi minimal satu rekening untuk menyalakan transfer bank',
      });
    }
    if ((v.bankTransfer.enabled || v.cod.enabled) && !v.whatsapp) {
      ctx.addIssue({
        code: 'custom',
        path: ['whatsapp'],
        message: 'Nomor WhatsApp wajib diisi agar pembeli bisa konfirmasi',
      });
    }
  });
export type PaymentSettings = z.output<typeof paymentSettingsSchema>;

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  bankTransfer: { enabled: false, accounts: [], hours: 24 },
  cod: { enabled: false },
};

/** `sites.settings.shop.payment`; isian rusak → semua metode manual mati. */
export function readPaymentSettings(settings: unknown): PaymentSettings {
  const shop =
    settings && typeof settings === 'object' ? (settings as Record<string, unknown>)['shop'] : null;
  const raw = shop && typeof shop === 'object' ? (shop as Record<string, unknown>)['payment'] : {};
  const parsed = paymentSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : DEFAULT_PAYMENT_SETTINGS;
}

/** Nomor dari form: spasi, '+', '-', titik & kurung dibuang; awalan 0 → 62. */
export function normalizeWhatsappNumber(input: string): string {
  const digits = input.replace(/[\s+\-().]/g, '');
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

/** Tautan `wa.me` dengan teks awal; `null` bila nomor tidak valid. */
export function whatsappHref(number: string | undefined, text: string): string | null {
  if (!number || !WHATSAPP_RE.test(number)) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(text.slice(0, 500))}`;
}

/**
 * Metode yang tersedia untuk pembeli, urut tampil. Gateway simulasi hanya bila environment
 * mengizinkannya (`simulated`). Daftar kosong = checkout mati (toko tampil sebagai katalog).
 */
export function availablePaymentMethods(settings: unknown, simulated: boolean): PaymentMethod[] {
  const p = readPaymentSettings(settings);
  const out: PaymentMethod[] = [];
  if (p.bankTransfer.enabled && p.bankTransfer.accounts.length > 0 && p.whatsapp) {
    out.push('bank_transfer');
  }
  if (p.cod.enabled && p.whatsapp) out.push('cod');
  if (simulated) out.push('fake');
  return out;
}

/**
 * COD tidak punya batas bayar sungguhan (dibayar saat barang tiba). Batas panjang ini hanya
 * pengaman agar stok pesanan yang terlupakan akhirnya kembali; admin menandai lunas atau
 * membatalkan jauh sebelum itu.
 */
export const COD_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** Lama pesanan menunggu pembayaran, per metode. */
export function paymentWindowMs(method: PaymentMethod, settings: unknown): number {
  if (method === 'cod') return COD_WINDOW_MS;
  if (method === 'bank_transfer') {
    return readPaymentSettings(settings).bankTransfer.hours * 60 * 60 * 1000;
  }
  return ORDER_PAYMENT_WINDOW_MS;
}

/** Isian form admin (nama field datar) → pengaturan tervalidasi. */
export function parsePaymentSettingsForm(
  form: FormData,
): { ok: true; value: PaymentSettings } | { ok: false; issues: FieldIssue[] } {
  const str = (name: string): string => {
    const v = form.get(name);
    return typeof v === 'string' ? v.trim() : '';
  };
  const accounts: { bank: string; number: string; holder: string }[] = [];
  for (let i = 0; i < MAX_BANK_ACCOUNTS; i++) {
    const row = {
      bank: str(`bank.${String(i)}`),
      number: str(`number.${String(i)}`),
      holder: str(`holder.${String(i)}`),
    };
    // Baris yang kosong semua diabaikan (slot cadangan di form).
    if (row.bank || row.number || row.holder) accounts.push(row);
  }
  const wa = normalizeWhatsappNumber(str('whatsapp'));
  const hours = Number(str('hours') || '24');
  const parsed = paymentSettingsSchema.safeParse({
    whatsapp: wa === '' ? undefined : wa,
    bankTransfer: {
      enabled: form.get('bankTransfer') === 'on',
      accounts,
      hours: Number.isFinite(hours) ? hours : Number.NaN,
    },
    cod: { enabled: form.get('cod') === 'on' },
  });
  return parsed.success
    ? { ok: true, value: parsed.data }
    : { ok: false, issues: zodIssues(parsed.error) };
}

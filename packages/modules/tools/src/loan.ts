/**
 * Kalkulator cicilan (alat contoh Fase 2, ADR 0026). Hitungan murni di browser: tidak ada
 * data yang dikirim ke server. Metode anuitas (cicilan tetap, bunga menurun) atau flat
 * (bunga dihitung dari pokok awal).
 */
import { z } from 'zod';

import { CURRENCIES, LOAN_METHODS, MAX_AMOUNT } from './loan-math';

export * from './loan-math';

const amount = z.number().int().min(1).max(MAX_AMOUNT);
const months = z.number().int().min(1).max(360);

/** Konfigurasi dari admin (tanpa `tool`, `title`, `intro`: itu milik blok). */
export const loanConfigShape = {
  currency: z.enum(CURRENCIES).default('IDR'),
  method: z.enum(LOAN_METHODS).default('annuity'),
  /** Bunga per tahun dalam persen, mis. 9.5. */
  annualRate: z.number().min(0).max(100).default(10),
  /** Pengunjung boleh mengubah bunga. */
  rateEditable: z.boolean().default(false),
  minAmount: amount.default(1_000_000),
  maxAmount: amount.default(500_000_000),
  defaultAmount: amount.default(50_000_000),
  maxTenorMonths: months.default(60),
  defaultTenorMonths: months.default(12),
  note: z.string().trim().min(1).max(500).optional(),
};

export interface LoanConfigLike {
  minAmount: number;
  maxAmount: number;
  defaultAmount: number;
  maxTenorMonths: number;
  defaultTenorMonths: number;
}

/** Aturan antar-isian; `path` relatif terhadap data blok. */
export function loanConfigIssues(c: LoanConfigLike): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if (c.minAmount > c.maxAmount)
    issues.push({ path: 'maxAmount', message: 'Jumlah maksimum harus ≥ jumlah minimum' });
  else if (c.defaultAmount < c.minAmount || c.defaultAmount > c.maxAmount)
    issues.push({
      path: 'defaultAmount',
      message: 'Jumlah awal harus di antara minimum dan maksimum',
    });
  if (c.defaultTenorMonths > c.maxTenorMonths)
    issues.push({
      path: 'defaultTenorMonths',
      message: 'Jangka waktu awal tidak boleh melebihi jangka waktu maksimum',
    });
  return issues;
}

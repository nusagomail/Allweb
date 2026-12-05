/**
 * Kalkulator cicilan (alat contoh Fase 2, ADR 0026). Hitungan murni di browser: tidak ada
 * data yang dikirim ke server. Metode anuitas (cicilan tetap, bunga menurun) atau flat
 * (bunga dihitung dari pokok awal).
 */
import { z } from 'zod';

export const CURRENCIES = ['IDR', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const LOAN_METHODS = ['annuity', 'flat'] as const;
export type LoanMethod = (typeof LOAN_METHODS)[number];

const MAX_AMOUNT = 1_000_000_000_000;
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

export interface LoanInput {
  principal: number;
  annualRate: number;
  months: number;
  method: LoanMethod;
  currency: Currency;
}

export interface LoanResult {
  monthly: number;
  totalInterest: number;
  totalPayment: number;
}

const MINOR_UNITS: Record<Currency, number> = { IDR: 0, USD: 2 };

const roundTo = (value: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

/** `null` bila input tidak masuk akal (kosong, negatif, bukan angka). */
export function calculateLoan(input: LoanInput): LoanResult | null {
  const { principal, annualRate, months: n, method, currency } = input;
  if (!Number.isFinite(principal) || principal <= 0 || principal > MAX_AMOUNT) return null;
  if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100) return null;
  if (!Number.isInteger(n) || n < 1 || n > 360) return null;

  let monthlyRaw: number;
  if (method === 'flat') {
    monthlyRaw = (principal + (principal * (annualRate / 100) * n) / 12) / n;
  } else {
    const r = annualRate / 100 / 12;
    monthlyRaw = r === 0 ? principal / n : (principal * r) / (1 - (1 + r) ** -n);
  }
  const digits = MINOR_UNITS[currency];
  const monthly = roundTo(monthlyRaw, digits);
  // Total = cicilan yang ditampilkan × jumlah bulan, supaya angka di layar konsisten.
  const totalPayment = roundTo(monthly * n, digits);
  return {
    monthly,
    totalPayment,
    totalInterest: Math.max(0, roundTo(totalPayment - principal, digits)),
  };
}

/** Pilihan jangka waktu (bulan) untuk pengunjung: 6, 12, 18, 24, lalu per tahun. */
export function tenorOptions(maxMonths: number, defaultMonths: number): number[] {
  const base = [3, 6, 12, 18, 24];
  for (let m = 36; m <= 360; m += 12) base.push(m);
  const set = new Set(base.filter((m) => m <= maxMonths));
  set.add(Math.min(defaultMonths, maxMonths));
  set.add(maxMonths);
  return [...set].sort((a, b) => a - b);
}

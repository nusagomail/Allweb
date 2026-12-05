/**
 * Hitungan kalkulator cicilan, TANPA dependensi (dipakai island di browser). Schema Zod ada di
 * `loan.ts` dan hanya dipakai server/admin, supaya Zod tidak ikut terkirim ke pengunjung.
 */
export const CURRENCIES = ['IDR', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const LOAN_METHODS = ['annuity', 'flat'] as const;
export type LoanMethod = (typeof LOAN_METHODS)[number];

export const MAX_AMOUNT = 1_000_000_000_000;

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

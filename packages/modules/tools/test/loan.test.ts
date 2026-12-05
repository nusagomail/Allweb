import { describe, expect, it } from 'vitest';
import { calculateLoan, tenorOptions, toolDataSchema } from '../src';

describe('calculateLoan', () => {
  it('anuitas: 100 juta, 12%/th, 12 bulan', () => {
    const r = calculateLoan({
      principal: 100_000_000,
      annualRate: 12,
      months: 12,
      method: 'annuity',
      currency: 'IDR',
    });
    expect(r).toEqual({ monthly: 8_884_879, totalPayment: 106_618_548, totalInterest: 6_618_548 });
  });

  it('flat: bunga dari pokok awal', () => {
    const r = calculateLoan({
      principal: 12_000_000,
      annualRate: 10,
      months: 12,
      method: 'flat',
      currency: 'IDR',
    });
    expect(r).toEqual({ monthly: 1_100_000, totalPayment: 13_200_000, totalInterest: 1_200_000 });
  });

  it('bunga 0% dan USD dibulatkan ke sen', () => {
    expect(
      calculateLoan({
        principal: 1000,
        annualRate: 0,
        months: 3,
        method: 'annuity',
        currency: 'USD',
      }),
    ).toEqual({ monthly: 333.33, totalPayment: 999.99, totalInterest: 0 });
  });

  it('input tidak masuk akal → null', () => {
    const ok = {
      principal: 1000,
      annualRate: 5,
      months: 12,
      method: 'annuity',
      currency: 'IDR',
    } as const;
    expect(calculateLoan({ ...ok, principal: Number.NaN })).toBeNull();
    expect(calculateLoan({ ...ok, principal: -5 })).toBeNull();
    expect(calculateLoan({ ...ok, months: 0 })).toBeNull();
    expect(calculateLoan({ ...ok, months: 1.5 })).toBeNull();
    expect(calculateLoan({ ...ok, annualRate: 101 })).toBeNull();
  });
});

describe('tenorOptions', () => {
  it('dibatasi maksimum dan selalu memuat nilai awal & maksimum', () => {
    expect(tenorOptions(30, 9)).toEqual([3, 6, 9, 12, 18, 24, 30]);
    expect(tenorOptions(60, 12)).toEqual([3, 6, 12, 18, 24, 36, 48, 60]);
  });
});

describe('toolDataSchema', () => {
  const schema = toolDataSchema;

  it('mengisi nilai bawaan', () => {
    const r = schema.parse({ tool: 'loan_calculator' });
    expect(r).toMatchObject({ currency: 'IDR', method: 'annuity', defaultTenorMonths: 12 });
  });

  it('menolak alat tak dikenal, isian asing, dan aturan antar-isian', () => {
    expect(schema.safeParse({ tool: 'x' }).success).toBe(false);
    expect(schema.safeParse({ tool: 'loan_calculator', script: '<x>' }).success).toBe(false);
    const bad = schema.safeParse({
      tool: 'loan_calculator',
      minAmount: 10,
      maxAmount: 5,
      defaultTenorMonths: 70,
    });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues.map((i) => i.path.join('.')).sort()).toEqual([
      'defaultTenorMonths',
      'maxAmount',
    ]);
    expect(
      schema.safeParse({ tool: 'loan_calculator', defaultAmount: 1 }).error?.issues[0]?.path,
    ).toEqual(['defaultAmount']);
  });
});

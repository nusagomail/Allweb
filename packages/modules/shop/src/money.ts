import { CURRENCY_DIGITS, type Currency } from './settings';

const LOCALE_TAG = { id: 'id-ID', en: 'en-US' } as const;
const formatters = new Map<string, Intl.NumberFormat>();

/** Format harga untuk tampilan, mis. 150000 IDR → "Rp 150.000" (id) / "IDR 150,000" (en). */
export function formatPrice(amount: number, currency: Currency, locale: 'id' | 'en'): string {
  const key = `${locale}:${currency}`;
  let f = formatters.get(key);
  if (!f) {
    const digits = CURRENCY_DIGITS[currency];
    f = new Intl.NumberFormat(LOCALE_TAG[locale], {
      style: 'currency',
      currency,
      currencyDisplay: locale === 'id' ? 'symbol' : 'code',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formatters.set(key, f);
  }
  // Spasi tak terputus dari Intl dirapikan jadi spasi biasa agar konsisten di semua tampilan.
  return f.format(amount).replace(/\u00a0/g, ' ');
}

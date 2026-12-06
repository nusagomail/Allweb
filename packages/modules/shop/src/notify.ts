/**
 * Email "ada pesanan baru" ke pemilik situs (ADR 0040). Memakai konfigurasi email form kontak
 * (ADR 0009: binding `send_email` + penerima `settings.contact.notifyEmail`); bila belum
 * dikonfigurasi, tidak ada email (pesanan tetap masuk ke Admin → Toko → Pesanan). Data pembeli
 * tidak pernah dirender sebagai HTML mentah.
 */
import type { Order, OrderItem } from '@allweb/db';

import { formatPrice } from './money';
import { CURRENCIES } from './settings';

export interface OrderNotificationEmail {
  from: { name: string; email: string };
  to: string;
  replyTo: { name: string; email: string };
  subject: string;
  text: string;
  html: string;
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  bank_transfer: 'Transfer bank',
  cod: 'Bayar di tempat (COD)',
  fake: 'Simulasi (bukan uang sungguhan)',
};

/** Satu baris, tanpa karakter kontrol (mencegah header injection di subjek/nama). */
const oneLine = (s: string, max: number): string =>
  s
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .trim()
    .slice(0, max);

const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function buildOrderNotificationEmail(input: {
  siteName: string;
  /** Alamat pengirim di domain yang sudah di-onboard ke Email Service. */
  from: string;
  to: string;
  order: Order;
  items: OrderItem[];
}): OrderNotificationEmail {
  const { order } = input;
  const site = oneLine(input.siteName, 120);
  const buyer = oneLine(order.customerName, 120);
  const currency = CURRENCIES.find((c) => c === order.currency) ?? 'IDR';
  const money = (n: number) => formatPrice(n, currency, 'id');
  const method = PAYMENT_METHOD_LABELS[order.paymentProvider] ?? order.paymentProvider;
  const lines = input.items.map((i) => {
    const name = oneLine(
      i.variantName ? `${i.productName} · ${i.variantName}` : i.productName,
      200,
    );
    return { name, qty: i.quantity, total: money(i.lineTotal) };
  });
  const rows: [string, string][] = [
    ['Nomor pesanan', order.number],
    ['Total', money(order.total)],
    ['Pembayaran', method],
    ['Nama', buyer],
    ['Email', order.customerEmail],
    ['Telepon/WhatsApp', oneLine(order.customerPhone, 40)],
    ['Alamat', order.shippingAddress],
    ...(order.note ? ([['Catatan', order.note]] as [string, string][]) : []),
  ];
  const footer =
    'Lihat dan kelola pesanan di Admin → Toko → Pesanan. Untuk transfer bank, cek mutasi rekening sebelum menandai lunas.';

  const text = [
    `Pesanan baru di ${site}.`,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    'Barang:',
    ...lines.map((l) => `- ${l.name} × ${String(l.qty)} = ${l.total}`),
    '',
    '--',
    footer,
  ].join('\n');

  const html = [
    `<p>Pesanan baru di <strong>${escapeHtml(site)}</strong>.</p>`,
    '<table>',
    ...rows.map(
      ([k, v]) =>
        `<tr><th align="left" valign="top">${escapeHtml(k)}</th><td style="white-space:pre-line">${escapeHtml(v)}</td></tr>`,
    ),
    '</table>',
    '<p><strong>Barang</strong></p>',
    '<ul>',
    ...lines.map(
      (l) => `<li>${escapeHtml(l.name)} × ${String(l.qty)} = ${escapeHtml(l.total)}</li>`,
    ),
    '</ul>',
    `<p>${escapeHtml(footer)}</p>`,
  ].join('');

  return {
    from: { name: site, email: input.from },
    to: input.to,
    replyTo: { name: buyer, email: order.customerEmail },
    subject: oneLine(
      `[${site}] Pesanan baru ${order.number} · ${money(order.total)} (${method})`,
      200,
    ),
    text,
    html,
  };
}

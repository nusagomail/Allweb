import { toSiteId, type Order, type OrderItem } from '@allweb/db';
import { describe, expect, it } from 'vitest';

import { buildOrderNotificationEmail } from '../src';

const SITE = toSiteId('5a000000-0000-4000-8000-000000000001');

const order = {
  id: 'o1',
  siteId: SITE,
  number: '7KQ2-M9XA',
  status: 'pending_payment',
  locale: 'id',
  currency: 'IDR',
  subtotal: 170_000,
  total: 170_000,
  customerName: 'Sari\r\nBcc: x@evil.test <b>',
  customerEmail: 'sari@example.com',
  customerPhone: '0812-3456-7890',
  shippingAddress: 'Jl. Pantai No. 1\nPangandaran <script>',
  note: null,
  tokenHash: 'h',
  paymentProvider: 'bank_transfer',
  expiresAt: new Date(0),
  paidAt: null,
  closedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
} satisfies Order;

const items: OrderItem[] = [
  {
    id: 'i1',
    siteId: SITE,
    orderId: 'o1',
    productId: 'p1',
    variantId: 'v1',
    productName: 'Kopi Pesisir',
    variantName: '250 g',
    sku: null,
    unitPrice: 85_000,
    quantity: 2,
    lineTotal: 170_000,
    stockReserved: false,
    position: 0,
  },
];

describe('email pesanan baru', () => {
  it('berisi ringkasan pesanan; data pembeli tidak bisa menyisipkan header atau HTML', () => {
    const email = buildOrderNotificationEmail({
      siteName: 'Toko Pesisir',
      from: 'noreply@toko.example',
      to: 'pemilik@toko.example',
      order,
      items,
    });
    expect(email.subject).toBe(
      '[Toko Pesisir] Pesanan baru 7KQ2-M9XA · Rp 170.000 (Transfer bank)',
    );
    expect(email.from).toEqual({ name: 'Toko Pesisir', email: 'noreply@toko.example' });
    expect(email.replyTo.email).toBe('sari@example.com');
    expect(email.replyTo.name).not.toMatch(/[\r\n]/);
    expect(email.text).toContain('Kopi Pesisir · 250 g × 2 = Rp 170.000');
    expect(email.text).toContain('Pembayaran: Transfer bank');
    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<b>');
    expect(email.html).toContain('&lt;script&gt;');
  });
});

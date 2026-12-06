import {
  createSite,
  forSite,
  newId,
  orders,
  products,
  productTranslations,
  productVariants,
  type SiteScope,
} from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { placeOrder, ORDER_PAYMENT_WINDOW_MS } from '@allweb/module-shop';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { expireAllOverdueOrders } from '../src/orders';

const NOW = new Date(Date.UTC(2026, 11, 6, 3));
const BUYER = {
  name: 'Sari',
  email: 'sari@example.com',
  phone: '081234567890',
  address: 'Jl. Pantai No. 1, Pangandaran',
};

async function shopWithStock(scope: SiteScope, stock: number): Promise<string> {
  const id = newId();
  const variantId = newId();
  await scope.insert(products, {
    id,
    slug: 'kopi',
    status: 'published',
    publishedAt: new Date(Date.UTC(2026, 0, 1)),
  });
  await scope.insert(productTranslations, { productId: id, locale: 'id', name: 'Kopi' });
  await scope.insert(productVariants, { id: variantId, productId: id, price: 10_000, stock });
  return variantId;
}

async function buy(scope: SiteScope, variantId: string, at: Date) {
  const r = await placeOrder(scope, {
    lines: [{ variantId, quantity: 1 }],
    expectedTotal: null,
    customer: BUYER,
    locale: 'id',
    currency: 'IDR',
    provider: 'fake',
    now: at,
  });
  if (!r.ok) throw new Error('gagal membuat pesanan');
  return r.value.order.id;
}

describe('job kedaluwarsa pesanan', () => {
  it('menutup pesanan lewat batas di semua situs dan mengembalikan stok; idempotent', async () => {
    const { db, dispose } = await createTestDb();
    try {
      const a = forSite(db, (await createSite(db, { slug: 'ja', name: 'A', status: 'active' })).id);
      const b = forSite(db, (await createSite(db, { slug: 'jb', name: 'B', status: 'active' })).id);
      const va = await shopWithStock(a, 3);
      const vb = await shopWithStock(b, 3);
      const late = new Date(NOW.getTime() - ORDER_PAYMENT_WINDOW_MS - 60_000);
      const oldA = await buy(a, va, late);
      const oldB = await buy(b, vb, late);
      const fresh = await buy(a, va, NOW);

      expect(await expireAllOverdueOrders(db, NOW)).toEqual({
        sites: 2,
        expired: 2,
        failedSites: 0,
      });
      const status = async (s: SiteScope, id: string) =>
        (await s.findFirst(orders, eq(orders.id, id)))?.status;
      expect(await status(a, oldA)).toBe('expired');
      expect(await status(b, oldB)).toBe('expired');
      expect(await status(a, fresh)).toBe('pending_payment');
      const stock = async (s: SiteScope, id: string) =>
        (await s.findFirst(productVariants, eq(productVariants.id, id)))?.stock;
      expect(await stock(a, va)).toBe(2); // 3 − pesanan baru yang masih aktif
      expect(await stock(b, vb)).toBe(3);

      expect(await expireAllOverdueOrders(db, NOW)).toEqual({
        sites: 0,
        expired: 0,
        failedSites: 0,
      });
    } finally {
      await dispose();
    }
  });
});

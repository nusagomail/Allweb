import {
  createSite,
  forSite,
  newId,
  orders,
  payments,
  products,
  productTranslations,
  productVariants,
  type Db,
  type SiteScope,
} from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  applyCartAction,
  availablePaymentMethods,
  COD_WINDOW_MS,
  markOrderPaidByAdmin,
  parsePaymentSettingsForm,
  paymentWindowMs,
  readPaymentSettings,
  startManualPayment,
  whatsappHref,
  cancelOrderByAdmin,
  getOrderForAdmin,
  listOrdersForAdmin,
  closeUnpaidOrder,
  expireOverdueOrders,
  fakeGateway,
  getOrderForCustomer,
  markPaymentPaid,
  matchShopRoute,
  ORDER_PAYMENT_WINDOW_MS,
  parseCart,
  paymentGatewayFor,
  placeOrder,
  resolveCart,
  safeReturnUrl,
  serializeCart,
  startPayment,
  type CartLine,
} from '../src';

const NOW = new Date(Date.UTC(2026, 11, 6, 3));
const PAST = new Date(Date.UTC(2026, 0, 1));
const ORIGIN = 'https://toko.example';
const BUYER = {
  name: 'Sari Wulandari',
  email: 'sari@example.com',
  phone: '0812-3456-7890',
  address: 'Jl. Pantai No. 1, Pangandaran, Jawa Barat',
  note: '',
};

let db: Db;
let dispose: () => Promise<void>;
let a: SiteScope;
let b: SiteScope;
const v: Record<string, string> = {};

async function product(
  scope: SiteScope,
  slug: string,
  variants: { key: string; price: number; stock: number | null }[],
) {
  const id = newId();
  await scope.insert(products, { id, slug, status: 'published', publishedAt: PAST });
  await scope.insert(productTranslations, { productId: id, locale: 'id', name: `Produk ${slug}` });
  for (const [i, x] of variants.entries()) {
    const vid = newId();
    v[x.key] = vid;
    await scope.insert(productVariants, {
      id: vid,
      productId: id,
      price: x.price,
      stock: x.stock,
      position: i,
      name: { id: x.key },
    });
  }
  return id;
}

const stockOf = async (scope: SiteScope, key: string) =>
  (await scope.findFirst(productVariants, eq(productVariants.id, v[key] ?? '')))?.stock;

const order = (scope: SiteScope, lines: CartLine[], expectedTotal: number | null = null) =>
  placeOrder(scope, {
    lines,
    expectedTotal,
    customer: BUYER,
    locale: 'id',
    currency: 'IDR',
    provider: 'fake',
    now: NOW,
  });

beforeAll(async () => {
  ({ db, dispose } = await createTestDb());
  a = forSite(db, (await createSite(db, { slug: 'order-a', name: 'A', status: 'active' })).id);
  b = forSite(db, (await createSite(db, { slug: 'order-b', name: 'B', status: 'active' })).id);
  await product(a, 'kaos', [
    { key: 'kaos-s', price: 100_000, stock: 2 },
    { key: 'kaos-l', price: 120_000, stock: null },
  ]);
  await product(b, 'milik-b', [{ key: 'b', price: 5_000, stock: 10 }]);
});
afterAll(async () => {
  await dispose();
});

describe('keranjang di cookie', () => {
  it('bolak-balik, gabung baris ganda, batas jumlah; isi rusak → kosong', () => {
    let lines: CartLine[] = [];
    lines = applyCartAction(lines, { kind: 'add', variantId: 'x', quantity: 2 });
    lines = applyCartAction(lines, { kind: 'add', variantId: 'x', quantity: 98 });
    lines = applyCartAction(lines, { kind: 'add', variantId: 'y', quantity: 1 });
    expect(lines).toEqual([
      { variantId: 'x', quantity: 99 },
      { variantId: 'y', quantity: 1 },
    ]);
    expect(parseCart(serializeCart(lines))).toEqual(lines);
    expect(applyCartAction(lines, { kind: 'set', variantId: 'y', quantity: 0 })).toEqual([
      { variantId: 'x', quantity: 99 },
    ]);
    expect(applyCartAction(lines, { kind: 'remove', variantId: 'x' })).toHaveLength(1);
    for (const bad of ['', '!!!', btoa('{"a":1}'), btoa('[["x",0]]'), 'x'.repeat(5000)]) {
      expect(parseCart(bad)).toEqual([]);
    }
  });

  it('harga & stok dibaca ulang dari database; varian situs lain tidak ikut', async () => {
    const cart = await resolveCart(
      a,
      [
        { variantId: v['kaos-s'] ?? '', quantity: 5 },
        { variantId: v['kaos-l'] ?? '', quantity: 1 },
        { variantId: v['b'] ?? '', quantity: 1 },
      ],
      { locale: 'id', now: NOW },
    );
    expect(cart.lines.map((l) => [l.variantName, l.quantity, l.lineTotal])).toEqual([
      ['kaos-s', 2, 200_000], // dibatasi stok
      ['kaos-l', 1, 120_000],
    ]);
    expect(cart.subtotal).toBe(320_000);
    expect(cart.adjusted).toBe(true);
  });
});

describe('checkout', () => {
  it('data pembeli divalidasi; keranjang berubah → tidak membuat pesanan', async () => {
    const bad = await placeOrder(a, {
      lines: [{ variantId: v['kaos-l'] ?? '', quantity: 1 }],
      expectedTotal: null,
      customer: { ...BUYER, email: 'bukan-email', phone: 'abc' },
      locale: 'id',
      currency: 'IDR',
      provider: 'fake',
      now: NOW,
    });
    expect(bad.ok ? [] : 'issues' in bad ? bad.issues.map((i) => i.path).sort() : []).toEqual([
      'email',
      'phone',
    ]);
    const changed = await order(a, [{ variantId: v['kaos-l'] ?? '', quantity: 1 }], 99);
    expect(changed).toMatchObject({ ok: false, reason: 'changed' });
    expect(await order(a, [])).toMatchObject({ ok: false, reason: 'empty' });
    expect(await a.count(orders)).toBe(0);
  });

  it('pesanan menyalin harga & mengurangi stok; dua pembeli berebut stok terakhir', async () => {
    const lines = [
      { variantId: v['kaos-s'] ?? '', quantity: 2 },
      { variantId: v['kaos-l'] ?? '', quantity: 1 },
    ];
    const [first, second] = await Promise.all([order(a, lines, 320_000), order(a, lines, 320_000)]);
    const results = [first, second];
    const won = results.filter((r) => r.ok);
    expect(won).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ reason: 'changed' });
    expect(await stockOf(a, 'kaos-s')).toBe(0);
    expect(await stockOf(a, 'kaos-l')).toBeNull();

    const placed = won[0];
    if (!placed?.ok) throw new Error('tidak ada pesanan');
    const { order: o, items, token } = placed.value;
    expect(o).toMatchObject({ status: 'pending_payment', subtotal: 320_000, total: 320_000 });
    expect(o.number).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    expect(o.expiresAt.getTime()).toBe(NOW.getTime() + ORDER_PAYMENT_WINDOW_MS);
    expect(items.map((i) => [i.productName, i.variantName, i.unitPrice, i.stockReserved])).toEqual([
      ['Produk kaos', 'kaos-s', 100_000, true],
      ['Produk kaos', 'kaos-l', 120_000, false],
    ]);

    // Harga produk berubah sesudahnya → pesanan tetap memakai harga lama.
    await a.update(productVariants, { price: 999_000 }, eq(productVariants.id, v['kaos-l'] ?? ''));
    const seen = await getOrderForCustomer(a, o.id, token);
    expect(seen?.items[1]?.unitPrice).toBe(120_000);
    // Token salah / situs lain → tidak terlihat.
    expect(await getOrderForCustomer(a, o.id, 'x'.repeat(43))).toBeNull();
    expect(await getOrderForCustomer(b, o.id, token)).toBeNull();
    await a.update(productVariants, { price: 120_000 }, eq(productVariants.id, v['kaos-l'] ?? ''));

    // Pembayaran (gateway simulasi) → lunas, idempotent, jumlah harus cocok.
    const payment = await startPayment(
      a,
      fakeGateway(ORIGIN),
      placed.value,
      `${ORIGIN}/shop/order/${o.id}?t=${token}`,
    );
    expect(payment.checkoutUrl).toContain('/api/shop/fake-gateway?ref=fake_');
    const pay = (amount: number) =>
      markPaymentPaid(a, { provider: 'fake', reference: payment.providerRef, amount, now: NOW });
    expect(await pay(1)).toMatchObject({ ok: false, reason: 'amount_mismatch' });
    expect(await pay(320_000)).toMatchObject({ ok: true, alreadyPaid: false });
    expect(await pay(320_000)).toMatchObject({ ok: true, alreadyPaid: true });
    expect(
      await markPaymentPaid(b, {
        provider: 'fake',
        reference: payment.providerRef,
        amount: 320_000,
        now: NOW,
      }),
    ).toMatchObject({ ok: false, reason: 'not_found' });
    expect((await a.findFirst(payments, eq(payments.id, payment.id)))?.status).toBe('paid');
    // Pesanan lunas tidak bisa dibatalkan otomatis (stok tidak kembali).
    expect(await closeUnpaidOrder(a, o.id, 'cancelled', NOW)).toBeNull();
    expect(await stockOf(a, 'kaos-s')).toBe(0);
  });

  it('batal / kedaluwarsa mengembalikan stok sekali saja; bayar setelah tutup ditolak', async () => {
    await a.update(productVariants, { stock: 3 }, eq(productVariants.id, v['kaos-s'] ?? ''));
    const placed = await order(a, [{ variantId: v['kaos-s'] ?? '', quantity: 2 }]);
    if (!placed.ok) throw new Error('gagal');
    expect(await stockOf(a, 'kaos-s')).toBe(1);
    const payment = await startPayment(a, fakeGateway(ORIGIN), placed.value, ORIGIN);

    const later = new Date(NOW.getTime() + ORDER_PAYMENT_WINDOW_MS + 1);
    expect(await expireOverdueOrders(a, NOW)).toBe(0);
    expect(await expireOverdueOrders(b, later)).toBe(0); // situs lain tidak menyentuh
    expect(await expireOverdueOrders(a, later)).toBe(1);
    expect(await expireOverdueOrders(a, later)).toBe(0);
    expect(await stockOf(a, 'kaos-s')).toBe(3);
    expect(await closeUnpaidOrder(a, placed.value.order.id, 'cancelled', later)).toBeNull();
    expect(await stockOf(a, 'kaos-s')).toBe(3);
    expect(
      await markPaymentPaid(a, {
        provider: 'fake',
        reference: payment.providerRef,
        amount: 200_000,
        now: later,
      }),
    ).toMatchObject({ ok: false, reason: 'closed' });
  });
});

describe('gateway & rute', () => {
  it('gateway simulasi tidak pernah aktif di production; URL kembali harus situs sendiri', () => {
    expect(paymentGatewayFor({ gateway: 'fake', appEnv: 'staging' }, ORIGIN)?.id).toBe('fake');
    expect(paymentGatewayFor({ gateway: 'fake', appEnv: 'production' }, ORIGIN)).toBeNull();
    // Build lokal/E2E memakai APP_ENV production, tetapi di localhost.
    expect(
      paymentGatewayFor({ gateway: 'fake', appEnv: 'production' }, 'http://situs-a.localhost:4329'),
    ).not.toBeNull();
    expect(
      paymentGatewayFor({ gateway: 'fake', appEnv: 'production' }, 'https://localhost.example.com'),
    ).toBeNull();
    expect(paymentGatewayFor({ gateway: undefined, appEnv: 'staging' }, ORIGIN)).toBeNull();
    const id = '5a000000-0000-4000-8000-000000000001';
    expect(safeReturnUrl(`${ORIGIN}/shop/order/${id}?t=abc`, ORIGIN)).toBe(
      `${ORIGIN}/shop/order/${id}?t=abc`,
    );
    expect(safeReturnUrl(`${ORIGIN}/en/shop/order/${id}`, ORIGIN)).not.toBeNull();
    expect(safeReturnUrl(`https://jahat.example/shop/order/${id}`, ORIGIN)).toBeNull();
    expect(safeReturnUrl(`${ORIGIN}/admin`, ORIGIN)).toBeNull();
    expect(safeReturnUrl('//jahat.example/x', ORIGIN)).toBeNull();
  });

  it('keranjang, checkout, status pesanan bukan slug produk', () => {
    expect(matchShopRoute('/shop/cart')).toEqual({ kind: 'cart' });
    expect(matchShopRoute('/shop/checkout')).toEqual({ kind: 'checkout' });
    const id = '5a000000-0000-4000-8000-000000000001';
    expect(matchShopRoute(`/shop/order/${id}`)).toEqual({ kind: 'order', id });
    expect(matchShopRoute('/shop/order')).toBeNull();
    expect(matchShopRoute('/shop/order/xyz')).toBeNull();
  });
});

describe('pesanan di admin', () => {
  it('daftar per tab & pencarian, kedaluwarsa ditutup, batal hanya untuk yang belum bayar', async () => {
    const { db: adb, dispose: close } = await createTestDb();
    try {
      const s = forSite(
        adb,
        (await createSite(adb, { slug: 'adm', name: 'Adm', status: 'active' })).id,
      );
      const other = forSite(
        adb,
        (await createSite(adb, { slug: 'adm2', name: 'Adm2', status: 'active' })).id,
      );
      await product(s, 'adm-kopi', [{ key: 'adm-kopi', price: 10_000, stock: 5 }]);
      const buy = async (when: Date) => {
        const r = await placeOrder(s, {
          lines: [{ variantId: v['adm-kopi'] ?? '', quantity: 1 }],
          expectedTotal: null,
          customer: BUYER,
          locale: 'id',
          currency: 'IDR',
          provider: 'fake',
          now: when,
        });
        if (!r.ok) throw new Error('gagal');
        return r.value;
      };
      const old = await buy(new Date(NOW.getTime() - ORDER_PAYMENT_WINDOW_MS - 1000));
      const paid = await buy(NOW);
      const pay = await startPayment(s, fakeGateway(ORIGIN), paid, ORIGIN);
      await markPaymentPaid(s, {
        provider: 'fake',
        reference: pay.providerRef,
        amount: 10_000,
        now: NOW,
      });
      const open = await buy(NOW);
      expect(await stockOf(s, 'adm-kopi')).toBe(2);

      const all = await listOrdersForAdmin(s, { filter: 'all', page: 1, now: NOW });
      expect(all.counts).toEqual({ all: 3, pending: 1, paid: 1, closed: 1 });
      expect(await stockOf(s, 'adm-kopi')).toBe(3); // yang kedaluwarsa melepas stok
      expect(all.rows[0]?.itemCount).toBe(1);
      expect(
        (await listOrdersForAdmin(s, { filter: 'paid', page: 1, now: NOW })).rows.map(
          (r) => r.order.id,
        ),
      ).toEqual([paid.order.id]);
      expect(
        (
          await listOrdersForAdmin(s, {
            filter: 'all',
            q: open.order.number.toLowerCase(),
            page: 1,
            now: NOW,
          })
        ).total,
      ).toBe(1);
      expect(
        (await listOrdersForAdmin(s, { filter: 'all', q: '%', page: 1, now: NOW })).total,
      ).toBe(3);
      expect((await listOrdersForAdmin(other, { filter: 'all', page: 1, now: NOW })).total).toBe(0);

      expect((await getOrderForAdmin(s, old.order.id, NOW))?.order.status).toBe('expired');
      expect(await getOrderForAdmin(other, open.order.id, NOW)).toBeNull();
      expect(await cancelOrderByAdmin(s, paid.order.id, NOW)).toBeNull();
      expect(await cancelOrderByAdmin(other, open.order.id, NOW)).toBeNull();
      expect((await cancelOrderByAdmin(s, open.order.id, NOW))?.status).toBe('cancelled');
      expect(await stockOf(s, 'adm-kopi')).toBe(4);
    } finally {
      await close();
    }
  });
});

describe('pembayaran manual (transfer bank & COD)', () => {
  const form = (fields: Record<string, string>) => {
    const f = new FormData();
    for (const [k, val] of Object.entries(fields)) f.set(k, val);
    return f;
  };

  it('form pengaturan: nomor WA dinormalkan, rekening wajib bila transfer menyala', () => {
    const ok = parsePaymentSettingsForm(
      form({
        whatsapp: '0812-3456 7890',
        bankTransfer: 'on',
        'bank.0': 'BCA',
        'number.0': '123 456 7890',
        'holder.0': 'Toko Pesisir',
        'bank.1': '',
        hours: '12',
        cod: 'on',
      }),
    );
    expect(ok).toEqual({
      ok: true,
      value: {
        whatsapp: '6281234567890',
        bankTransfer: {
          enabled: true,
          accounts: [{ bank: 'BCA', number: '123 456 7890', holder: 'Toko Pesisir' }],
          hours: 12,
        },
        cod: { enabled: true },
      },
    });

    const noAccount = parsePaymentSettingsForm(
      form({ whatsapp: '6281234567890', bankTransfer: 'on' }),
    );
    expect(noAccount.ok).toBe(false);
    if (!noAccount.ok) expect(noAccount.issues[0]?.path).toBe('bankTransfer.accounts');
    const noWa = parsePaymentSettingsForm(form({ cod: 'on' }));
    expect(!noWa.ok && noWa.issues[0]?.path).toBe('whatsapp');
    const badHours = parsePaymentSettingsForm(form({ hours: '0' }));
    expect(badHours.ok).toBe(false);
    // Semua mati: boleh tanpa nomor WA.
    expect(parsePaymentSettingsForm(form({})).ok).toBe(true);
  });

  it('metode tersedia mengikuti pengaturan; isian rusak → semua mati', () => {
    const settings = {
      shop: {
        payment: {
          whatsapp: '6281234567890',
          bankTransfer: {
            enabled: true,
            accounts: [{ bank: 'BCA', number: '1234', holder: 'X Y' }],
          },
          cod: { enabled: true },
        },
      },
    };
    expect(availablePaymentMethods(settings, false)).toEqual(['bank_transfer', 'cod']);
    expect(availablePaymentMethods(settings, true)).toEqual(['bank_transfer', 'cod', 'fake']);
    expect(availablePaymentMethods({}, false)).toEqual([]);
    expect(
      availablePaymentMethods({ shop: { payment: { cod: { enabled: 'ya' } } } }, true),
    ).toEqual(['fake']);
    expect(readPaymentSettings(null).cod.enabled).toBe(false);
    expect(paymentWindowMs('bank_transfer', settings)).toBe(24 * 3_600_000);
    expect(paymentWindowMs('cod', settings)).toBe(COD_WINDOW_MS);
    expect(paymentWindowMs('fake', settings)).toBe(ORDER_PAYMENT_WINDOW_MS);
    expect(whatsappHref('6281234567890', 'Halo & salam')).toBe(
      'https://wa.me/6281234567890?text=Halo%20%26%20salam',
    );
    expect(whatsappHref('08123', 'x')).toBeNull();
    expect(whatsappHref(undefined, 'x')).toBeNull();
  });

  it('pesanan transfer: batas sesuai pengaturan, admin tandai lunas sekali; gateway tidak bisa', async () => {
    const { db: mdb, dispose: close } = await createTestDb();
    try {
      const s = forSite(
        mdb,
        (await createSite(mdb, { slug: 'man', name: 'Man', status: 'active' })).id,
      );
      const other = forSite(
        mdb,
        (await createSite(mdb, { slug: 'man2', name: 'Man2', status: 'active' })).id,
      );
      await product(s, 'man-teh', [{ key: 'man-teh', price: 25_000, stock: 3 }]);
      const buy = async (provider: string, windowMs: number) => {
        const r = await placeOrder(s, {
          lines: [{ variantId: v['man-teh'] ?? '', quantity: 1 }],
          expectedTotal: 25_000,
          customer: BUYER,
          locale: 'id',
          currency: 'IDR',
          provider,
          now: NOW,
          paymentWindowMs: windowMs,
        });
        if (!r.ok) throw new Error('gagal');
        return r.value;
      };
      const transfer = await buy('bank_transfer', 5 * 3_600_000);
      expect(transfer.order.expiresAt.getTime() - NOW.getTime()).toBe(5 * 3_600_000);
      const pay = await startManualPayment(s, transfer.order, 'bank_transfer');
      expect(pay).toMatchObject({
        providerRef: transfer.order.number,
        checkoutUrl: null,
        amount: 25_000,
      });

      expect(await markOrderPaidByAdmin(other, transfer.order.id, NOW)).toEqual({
        ok: false,
        reason: 'not_found',
      });
      const first = await markOrderPaidByAdmin(s, transfer.order.id, NOW);
      expect(first.ok && first.order.status).toBe('paid');
      expect((await markOrderPaidByAdmin(s, transfer.order.id, NOW)).ok).toBe(true);
      const detail = await getOrderForAdmin(s, transfer.order.id, NOW);
      expect(detail?.payment?.status).toBe('paid');
      expect(await stockOf(s, 'man-teh')).toBe(2); // stok tetap terpotong (barang terjual)

      // COD yang dibatalkan tidak bisa ditandai lunas; pesanan gateway tidak lewat jalur admin.
      const cod = await buy('cod', COD_WINDOW_MS);
      await startManualPayment(s, cod.order, 'cod');
      await cancelOrderByAdmin(s, cod.order.id, NOW);
      expect(await markOrderPaidByAdmin(s, cod.order.id, NOW)).toEqual({
        ok: false,
        reason: 'closed',
      });
      const gw = await buy('fake', ORDER_PAYMENT_WINDOW_MS);
      await startPayment(s, fakeGateway(ORIGIN), gw, ORIGIN);
      expect(await markOrderPaidByAdmin(s, gw.order.id, NOW)).toEqual({
        ok: false,
        reason: 'not_manual',
      });
    } finally {
      await close();
    }
  });
});

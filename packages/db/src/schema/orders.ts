/**
 * Pesanan toko (WORKPLAN Fase 4 tugas 3, ADR 0036).
 * - Keranjang TIDAK disimpan di database (cookie berisi id varian + jumlah); baris baru hanya
 *   dibuat saat pembeli checkout.
 * - `order_items` menyimpan salinan nama, SKU, dan harga saat checkout: perubahan produk
 *   sesudahnya tidak mengubah pesanan. Tidak ada FK ke produk/varian (produk boleh dihapus).
 * - `payments`: satu baris per sesi pembayaran di gateway. Unik per (situs, gateway, referensi)
 *   supaya notifikasi ganda dari gateway tidak diproses dua kali (idempotensi, tugas 4).
 * - Token halaman status pesanan hanya disimpan sebagai hash SHA-256.
 */
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import { createdAt, updatedAt } from './columns';
import { LOCALES } from './content';
import { localeCheck, siteId } from './helpers';

export const ORDER_STATUSES = ['pending_payment', 'paid', 'cancelled', 'expired'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'expired'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    /** Nomor pesanan yang dibaca manusia (mis. "7KQ2-M9XA"), unik per situs. */
    number: text('number').notNull(),
    status: text('status', { enum: ORDER_STATUSES }).notNull().default('pending_payment'),
    locale: text('locale', { enum: LOCALES }).notNull(),
    currency: text('currency').notNull(),
    /** Jumlah harga barang (satuan terkecil mata uang). */
    subtotal: integer('subtotal').notNull(),
    /** Yang harus dibayar. Sama dengan subtotal sampai ongkir/diskon ada. */
    total: integer('total').notNull(),
    customerName: text('customer_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    customerPhone: text('customer_phone').notNull(),
    shippingAddress: text('shipping_address').notNull(),
    note: text('note'),
    /** SHA-256 (hex) token halaman status pesanan. */
    tokenHash: text('token_hash').notNull(),
    /** Gateway yang dipakai saat checkout (mis. `fake`). */
    paymentProvider: text('payment_provider').notNull(),
    /** Batas bayar; lewat dari ini pesanan kedaluwarsa dan stoknya dikembalikan. */
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    paidAt: integer('paid_at', { mode: 'timestamp_ms' }),
    closedAt: integer('closed_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('orders_id_site').on(t.id, t.siteId),
    uniqueIndex('orders_site_number').on(t.siteId, t.number),
    index('orders_site_status_created_idx').on(t.siteId, t.status, t.createdAt),
    index('orders_status_expires_idx').on(t.status, t.expiresAt),
    check('orders_status', sql`${t.status} IN ('pending_payment', 'paid', 'cancelled', 'expired')`),
    check('orders_amounts', sql`${t.subtotal} >= 0 AND ${t.total} >= 0`),
    localeCheck('orders_locale', t.locale),
  ],
);

export const orderItems = sqliteTable(
  'order_items',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    orderId: text('order_id').notNull(),
    /** Referensi saja (tanpa FK): produk/varian boleh dihapus setelah dipesan. */
    productId: text('product_id').notNull(),
    variantId: text('variant_id').notNull(),
    productName: text('product_name').notNull(),
    variantName: text('variant_name'),
    sku: text('sku'),
    unitPrice: integer('unit_price').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotal: integer('line_total').notNull(),
    /** Stok varian ini dilacak & sudah dikurangi saat checkout (dikembalikan bila batal). */
    stockReserved: integer('stock_reserved', { mode: 'boolean' }).notNull().default(false),
    position: integer('position').notNull().default(0),
  },
  (t) => [
    index('order_items_order_idx').on(t.siteId, t.orderId, t.position),
    foreignKey({
      columns: [t.orderId, t.siteId],
      foreignColumns: [orders.id, orders.siteId],
    }).onDelete('cascade'),
    check('order_items_quantity', sql`${t.quantity} > 0`),
    check('order_items_amounts', sql`${t.unitPrice} >= 0 AND ${t.lineTotal} >= 0`),
  ],
);

export const payments = sqliteTable(
  'payments',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    orderId: text('order_id').notNull(),
    provider: text('provider').notNull(),
    /** ID sesi/transaksi dari gateway. */
    providerRef: text('provider_ref').notNull(),
    status: text('status', { enum: PAYMENT_STATUSES }).notNull().default('pending'),
    amount: integer('amount').notNull(),
    currency: text('currency').notNull(),
    /** URL halaman bayar (hosted checkout) dari gateway. */
    checkoutUrl: text('checkout_url'),
    paidAt: integer('paid_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('payments_site_provider_ref').on(t.siteId, t.provider, t.providerRef),
    index('payments_order_idx').on(t.siteId, t.orderId),
    foreignKey({
      columns: [t.orderId, t.siteId],
      foreignColumns: [orders.id, orders.siteId],
    }).onDelete('cascade'),
    check('payments_status', sql`${t.status} IN ('pending', 'paid', 'failed', 'expired')`),
    check('payments_amount', sql`${t.amount} >= 0`),
  ],
);

export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type Payment = typeof payments.$inferSelect;

/**
 * Pesanan di admin (Fase 4 tugas 5, bagian pesanan; ADR 0037). Semua lewat `forSite`.
 * Data pembeli hanya untuk admin situs itu; tidak ada query lintas situs.
 */
import { orders, type Order, type OrderStatus, type SiteScope } from '@allweb/db';
import { and, desc, eq, inArray, like, or, type SQL } from 'drizzle-orm';

import { isManualMethod } from './payment-methods';

import {
  closeUnpaidOrder,
  expireOverdueOrders,
  getOrder,
  markPaymentPaid,
  orderItemsFor,
  type OrderDetail,
} from './orders';

/** Kelompok tab di daftar pesanan. */
export const ORDER_FILTERS = ['all', 'pending', 'paid', 'closed'] as const;
export type OrderFilter = (typeof ORDER_FILTERS)[number];

export const isOrderFilter = (v: unknown): v is OrderFilter => ORDER_FILTERS.some((f) => f === v);

const FILTER_STATUSES: Record<Exclude<OrderFilter, 'all'>, OrderStatus[]> = {
  pending: ['pending_payment'],
  paid: ['paid'],
  closed: ['cancelled', 'expired'],
};

export const ADMIN_ORDERS_PER_PAGE = 30;

export interface AdminOrderRow {
  order: Order;
  itemCount: number;
}

export interface AdminOrderList {
  rows: AdminOrderRow[];
  total: number;
  counts: Record<OrderFilter, number>;
}

/** Nomor pesanan atau email/nama pembeli; karakter wildcard LIKE dibuang. */
function searchClause(q: string): SQL | undefined {
  const clean = q
    .trim()
    .slice(0, 100)
    .replace(/[%_\\]/g, '');
  if (!clean) return undefined;
  const pattern = `%${clean}%`;
  return or(
    like(orders.number, `%${clean.toUpperCase()}%`),
    like(orders.customerEmail, pattern),
    like(orders.customerName, pattern),
  );
}

/**
 * Daftar pesanan terbaru dulu. Pesanan yang lewat batas bayar ditutup dulu (stok kembali),
 * supaya admin tidak melihat "menunggu pembayaran" yang sebenarnya sudah kedaluwarsa.
 */
export async function listOrdersForAdmin(
  scope: SiteScope,
  opts: { filter: OrderFilter; q?: string; page: number; now: Date },
): Promise<AdminOrderList> {
  await expireOverdueOrders(scope, opts.now, 50);
  const search = searchClause(opts.q ?? '');
  const byFilter = (f: OrderFilter) =>
    f === 'all' ? search : and(inArray(orders.status, FILTER_STATUSES[f]), search);
  const where = byFilter(opts.filter);
  const page = Math.max(1, Math.floor(opts.page));
  const [list, total, ...counts] = await Promise.all([
    scope.findMany(orders, where, {
      orderBy: [desc(orders.createdAt), desc(orders.id)],
      limit: ADMIN_ORDERS_PER_PAGE,
      offset: (page - 1) * ADMIN_ORDERS_PER_PAGE,
    }),
    scope.count(orders, where),
    ...ORDER_FILTERS.map((f) => scope.count(orders, byFilter(f))),
  ]);
  const items = await orderItemsFor(
    scope,
    list.map((o) => o.id),
  );
  return {
    rows: list.map((order) => ({
      order,
      itemCount: items
        .filter((i) => i.orderId === order.id)
        .reduce((sum, i) => sum + i.quantity, 0),
    })),
    total,
    counts: Object.fromEntries(ORDER_FILTERS.map((f, i) => [f, counts[i] ?? 0])) as Record<
      OrderFilter,
      number
    >,
  };
}

/** Detail pesanan untuk admin (tanpa token). Lewat batas bayar → ditutup dulu. */
export async function getOrderForAdmin(
  scope: SiteScope,
  id: string,
  now: Date,
): Promise<OrderDetail | null> {
  if (!/^[\w-]{1,64}$/.test(id)) return null;
  const found = await getOrder(scope, id);
  if (found?.order.status === 'pending_payment' && found.order.expiresAt <= now) {
    await closeUnpaidOrder(scope, id, 'expired', now);
    return getOrder(scope, id);
  }
  return found;
}

/** Admin membatalkan pesanan yang belum dibayar (stok kembali). `null` = tidak bisa. */
export async function cancelOrderByAdmin(
  scope: SiteScope,
  id: string,
  now: Date,
): Promise<Order | null> {
  const found = await scope.findFirst(orders, eq(orders.id, id));
  if (found?.status !== 'pending_payment') return null;
  return closeUnpaidOrder(scope, id, 'cancelled', now);
}

export type AdminMarkPaidResult =
  | { ok: true; order: Order }
  | { ok: false; reason: 'not_found' | 'not_manual' | 'closed' | 'amount_mismatch' };

/**
 * Admin menandai lunas pesanan transfer bank/COD setelah uang diterima (ADR 0039). Hanya untuk
 * metode manual: pesanan lewat gateway dilunasi oleh notifikasi gateway yang terverifikasi.
 */
export async function markOrderPaidByAdmin(
  scope: SiteScope,
  id: string,
  now: Date,
): Promise<AdminMarkPaidResult> {
  const found = await getOrder(scope, id);
  if (!found?.payment) return { ok: false, reason: 'not_found' };
  if (!isManualMethod(found.order.paymentProvider)) return { ok: false, reason: 'not_manual' };
  if (found.order.status === 'paid') return { ok: true, order: found.order };
  const result = await markPaymentPaid(scope, {
    provider: found.payment.provider,
    reference: found.payment.providerRef,
    amount: found.order.total,
    now,
  });
  return result.ok ? { ok: true, order: result.order } : result;
}

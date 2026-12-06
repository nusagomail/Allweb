/**
 * Checkout & pesanan (WORKPLAN Fase 4 tugas 3, ADR 0036).
 *
 * Alur: keranjang (cookie) → `placeOrder` membaca ulang harga & stok dari database, mengurangi
 * stok secara atomik (`stock = stock - n WHERE stock >= n`), lalu menyimpan pesanan dengan
 * salinan harga → gateway membuat sesi bayar (`startPayment`) → pembeli diarahkan ke halaman
 * bayar gateway (hosted checkout; data kartu tidak lewat server kita) → notifikasi gateway
 * memanggil `markPaymentPaid` (idempotent).
 *
 * Pesanan yang tidak dibayar sampai `expires_at` kedaluwarsa dan stoknya dikembalikan.
 */
import { oneLine, optionalText, zodIssues, type ValidationResult } from '@allweb/core';
import {
  orderItems,
  orders,
  payments,
  productVariants,
  type Locale,
  type Order,
  type OrderItem,
  type Payment,
  type SiteScope,
} from '@allweb/db';
import { and, asc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';

import { resolveCart, type CartLine, type ResolvedCartLine } from './cart';
import type { Currency } from './settings';

/** Lama pembeli boleh menyelesaikan pembayaran sebelum stok dilepas. */
export const ORDER_PAYMENT_WINDOW_MS = 2 * 60 * 60 * 1000;

// ---- Token & nomor pesanan -----------------------------------------------------------

function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 32 byte acak (43 karakter base64url): kunci halaman status pesanan. */
export const newOrderToken = (): string => base64url(crypto.getRandomValues(new Uint8Array(32)));
export const isOrderToken = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);

export async function hashOrderToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Tanpa huruf/angka yang mirip (0/O, 1/I/L): mudah dibacakan lewat telepon/WhatsApp. */
const NUMBER_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function newOrderNumber(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const chars = [...bytes].map((b) => NUMBER_ALPHABET[b % NUMBER_ALPHABET.length] ?? '2');
  return `${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}

// ---- Data pembeli --------------------------------------------------------------------

export const checkoutInputSchema = z.object({
  name: oneLine(120).min(2, 'Nama wajib diisi'),
  email: z.string().trim().pipe(z.email('Alamat email belum benar').max(200)),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s-]{6,19}$/, 'Nomor telepon/WhatsApp belum benar'),
  address: z.string().trim().min(10, 'Alamat pengiriman terlalu pendek').max(1000),
  note: optionalText(z.string().trim().max(500)).default(null),
});
export type CheckoutInput = z.output<typeof checkoutInputSchema>;

export function validateCheckout(input: unknown): ValidationResult<CheckoutInput> {
  const parsed = checkoutInputSchema.safeParse(input);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : { ok: false, issues: zodIssues(parsed.error) };
}

// ---- Stok ----------------------------------------------------------------------------

/** Kurangi stok varian (hanya bila cukup). `false` = stok kurang (tidak ada yang berubah). */
async function reserve(scope: SiteScope, variantId: string, quantity: number): Promise<boolean> {
  const rows = await scope.update(
    productVariants,
    { stock: sql`${productVariants.stock} - ${quantity}` },
    and(eq(productVariants.id, variantId), gte(productVariants.stock, quantity)),
  );
  return rows.length > 0;
}

async function release(scope: SiteScope, variantId: string, quantity: number): Promise<void> {
  // Varian yang sudah dihapus atau berubah jadi "tidak dilacak" (NULL) dibiarkan.
  await scope.update(
    productVariants,
    { stock: sql`${productVariants.stock} + ${quantity}` },
    and(eq(productVariants.id, variantId), sql`${productVariants.stock} IS NOT NULL`),
  );
}

// ---- Buat pesanan --------------------------------------------------------------------

export interface PlacedOrder {
  order: Order;
  items: OrderItem[];
  /** Token asli (hanya ada di sini & di URL pembeli). */
  token: string;
}

export type PlaceOrderResult =
  | { ok: true; value: PlacedOrder }
  | { ok: false; reason: 'empty' | 'changed'; lines: ResolvedCartLine[] }
  | { ok: false; reason: 'invalid'; issues: { path: string; message: string }[] };

/**
 * Buat pesanan dari keranjang. Bila isi keranjang berubah sejak terakhir dilihat (harga naik,
 * stok habis), pesanan TIDAK dibuat (`changed`) supaya pembeli melihat angka terbaru dulu.
 */
export async function placeOrder(
  scope: SiteScope,
  input: {
    lines: readonly CartLine[];
    /** Total yang dilihat pembeli di halaman checkout (anti "harga berubah diam-diam"). */
    expectedTotal: number | null;
    customer: unknown;
    locale: Locale;
    currency: Currency;
    provider: string;
    now: Date;
    /** Lama menunggu pembayaran; bawaan 2 jam (gateway). Transfer/COD lebih lama (ADR 0039). */
    paymentWindowMs?: number;
  },
): Promise<PlaceOrderResult> {
  const customer = validateCheckout(input.customer);
  if (!customer.ok) return { ok: false, reason: 'invalid', issues: customer.issues };
  const cart = await resolveCart(scope, input.lines, { locale: input.locale, now: input.now });
  if (cart.lines.length === 0) return { ok: false, reason: 'empty', lines: [] };
  if (cart.adjusted || (input.expectedTotal !== null && input.expectedTotal !== cart.subtotal)) {
    return { ok: false, reason: 'changed', lines: cart.lines };
  }

  // Kurangi stok satu per satu; bila satu gagal (keduluan pembeli lain), kembalikan semuanya.
  const reserved: ResolvedCartLine[] = [];
  for (const line of cart.lines) {
    if (line.stock === null) continue;
    if (!(await reserve(scope, line.variantId, line.quantity))) {
      for (const r of reserved) await release(scope, r.variantId, r.quantity);
      const fresh = await resolveCart(scope, input.lines, { locale: input.locale, now: input.now });
      return { ok: false, reason: 'changed', lines: fresh.lines };
    }
    reserved.push(line);
  }

  const token = newOrderToken();
  const id = crypto.randomUUID();
  const base = {
    id,
    status: 'pending_payment' as const,
    locale: input.locale,
    currency: input.currency,
    subtotal: cart.subtotal,
    total: cart.subtotal,
    customerName: customer.value.name,
    customerEmail: customer.value.email,
    customerPhone: customer.value.phone,
    shippingAddress: customer.value.address,
    note: customer.value.note,
    tokenHash: await hashOrderToken(token),
    paymentProvider: input.provider,
    expiresAt: new Date(input.now.getTime() + (input.paymentWindowMs ?? ORDER_PAYMENT_WINDOW_MS)),
  };
  let order: Order | undefined;
  try {
    // Nomor acak 31^8: tabrakan nyaris mustahil, tetapi tetap dicoba ulang bila terjadi.
    for (let attempt = 0; attempt < 3 && !order; attempt++) {
      try {
        [order] = await scope.insert(orders, { ...base, number: newOrderNumber() });
      } catch (err) {
        if (attempt === 2) throw err;
      }
    }
    if (!order) throw new Error('Gagal membuat pesanan');
    const items = await scope.insert(
      orderItems,
      cart.lines.map((l, position) => ({
        id: crypto.randomUUID(),
        orderId: id,
        productId: l.productId,
        variantId: l.variantId,
        productName: l.productName,
        variantName: l.variantName,
        sku: l.sku,
        unitPrice: l.unitPrice,
        quantity: l.quantity,
        lineTotal: l.lineTotal,
        stockReserved: l.stock !== null,
        position,
      })),
    );
    return { ok: true, value: { order, items, token } };
  } catch (err) {
    for (const r of reserved) await release(scope, r.variantId, r.quantity);
    if (order) await scope.delete(orders, eq(orders.id, id));
    throw err;
  }
}

// ---- Baca pesanan --------------------------------------------------------------------

export interface OrderDetail {
  order: Order;
  items: OrderItem[];
  payment: Payment | null;
}

async function detail(scope: SiteScope, order: Order): Promise<OrderDetail> {
  const [items, pays] = await Promise.all([
    scope.findMany(orderItems, eq(orderItems.orderId, order.id), {
      orderBy: asc(orderItems.position),
    }),
    scope.findMany(payments, eq(payments.orderId, order.id), { orderBy: asc(payments.createdAt) }),
  ]);
  return { order, items, payment: pays.at(-1) ?? null };
}

/** Pesanan untuk halaman status pembeli: id + token harus cocok. */
export async function getOrderForCustomer(
  scope: SiteScope,
  orderId: string,
  token: string,
): Promise<OrderDetail | null> {
  if (!isOrderToken(token) || !/^[\w-]{1,64}$/.test(orderId)) return null;
  const order = await scope.findFirst(orders, eq(orders.id, orderId));
  if (!order || !sameHash(order.tokenHash, await hashOrderToken(token))) return null;
  return detail(scope, order);
}

export async function getOrder(scope: SiteScope, orderId: string): Promise<OrderDetail | null> {
  const order = await scope.findFirst(orders, eq(orders.id, orderId));
  return order ? detail(scope, order) : null;
}

// ---- Pembayaran ----------------------------------------------------------------------

/** Kontrak gateway pembayaran (hosted checkout). Implementasi nyata menyusul (BLUEPRINT §16 no.3). */
export interface PaymentGateway {
  id: string;
  /** Buat sesi bayar di gateway; kembalikan URL halaman bayar & referensinya. */
  createCheckout(input: {
    order: Order;
    items: OrderItem[];
    /** URL kembali ke halaman status pesanan (berisi token). */
    returnUrl: string;
  }): Promise<{ reference: string; checkoutUrl: string }>;
}

/** Catat sesi bayar baru untuk pesanan yang masih menunggu pembayaran. */
export async function startPayment(
  scope: SiteScope,
  gateway: PaymentGateway,
  placed: { order: Order; items: OrderItem[] },
  returnUrl: string,
): Promise<Payment> {
  const session = await gateway.createCheckout({ ...placed, returnUrl });
  const [row] = await scope.insert(payments, {
    id: crypto.randomUUID(),
    orderId: placed.order.id,
    provider: gateway.id,
    providerRef: session.reference,
    amount: placed.order.total,
    currency: placed.order.currency,
    checkoutUrl: session.checkoutUrl,
  });
  if (!row) throw new Error('Gagal menyimpan sesi pembayaran');
  return row;
}

/**
 * Catatan pembayaran untuk metode manual (transfer bank/COD, ADR 0039): referensinya nomor
 * pesanan, tanpa halaman bayar. Ditandai lunas oleh admin lewat `markPaymentPaid`.
 */
export async function startManualPayment(
  scope: SiteScope,
  order: Order,
  method: string,
): Promise<Payment> {
  const [row] = await scope.insert(payments, {
    id: crypto.randomUUID(),
    orderId: order.id,
    provider: method,
    providerRef: order.number,
    amount: order.total,
    currency: order.currency,
    checkoutUrl: null,
  });
  if (!row) throw new Error('Gagal menyimpan catatan pembayaran');
  return row;
}

/** Sesi bayar dari referensi gateway (mis. halaman bayar simulasi). */
export async function getPaymentByReference(
  scope: SiteScope,
  provider: string,
  reference: string,
): Promise<{ payment: Payment; order: Order } | null> {
  if (reference.length > 200) return null;
  const payment = await scope.findFirst(
    payments,
    and(eq(payments.provider, provider), eq(payments.providerRef, reference)),
  );
  const order = payment ? await scope.findFirst(orders, eq(orders.id, payment.orderId)) : undefined;
  return payment && order ? { payment, order } : null;
}

export type MarkPaidResult =
  | { ok: true; order: Order; alreadyPaid: boolean }
  | { ok: false; reason: 'not_found' | 'amount_mismatch' | 'closed' };

/**
 * Tandai lunas berdasarkan notifikasi gateway yang SUDAH diverifikasi pemanggil (signature).
 * Idempotent: notifikasi ganda tidak mengubah apa pun lagi.
 */
export async function markPaymentPaid(
  scope: SiteScope,
  input: { provider: string; reference: string; amount: number; now: Date },
): Promise<MarkPaidResult> {
  const payment = await scope.findFirst(
    payments,
    and(eq(payments.provider, input.provider), eq(payments.providerRef, input.reference)),
  );
  if (!payment) return { ok: false, reason: 'not_found' };
  const order = await scope.findFirst(orders, eq(orders.id, payment.orderId));
  if (!order) return { ok: false, reason: 'not_found' };
  if (order.status === 'paid') return { ok: true, order, alreadyPaid: true };
  if (input.amount !== payment.amount || payment.amount !== order.total) {
    return { ok: false, reason: 'amount_mismatch' };
  }
  // Pesanan yang sudah batal/kedaluwarsa (stok sudah dilepas) tidak dihidupkan otomatis:
  // admin yang memutuskan (refund atau proses manual).
  if (order.status !== 'pending_payment') return { ok: false, reason: 'closed' };
  // Pesanan dulu (bersyarat), baru catatan pembayaran: bila pesanan keburu ditutup di
  // antaranya, pembayaran tidak tercatat lunas.
  const [saved] = await scope.update(
    orders,
    { status: 'paid', paidAt: input.now },
    and(eq(orders.id, order.id), eq(orders.status, 'pending_payment')),
  );
  if (!saved) {
    const current = await scope.findFirst(orders, eq(orders.id, order.id));
    return current?.status === 'paid'
      ? { ok: true, order: current, alreadyPaid: true }
      : { ok: false, reason: 'closed' };
  }
  await scope.update(payments, { status: 'paid', paidAt: input.now }, eq(payments.id, payment.id));
  return { ok: true, order: saved, alreadyPaid: false };
}

// ---- Batal & kedaluwarsa -------------------------------------------------------------

/**
 * Tutup pesanan yang belum dibayar dan kembalikan stoknya. Hanya dari `pending_payment`,
 * jadi aman dipanggil berulang (stok tidak dikembalikan dua kali).
 */
export async function closeUnpaidOrder(
  scope: SiteScope,
  orderId: string,
  status: 'cancelled' | 'expired',
  now: Date,
): Promise<Order | null> {
  const [closed] = await scope.update(
    orders,
    { status, closedAt: now },
    and(eq(orders.id, orderId), eq(orders.status, 'pending_payment')),
  );
  if (!closed) return null;
  const items = await scope.findMany(
    orderItems,
    and(eq(orderItems.orderId, orderId), eq(orderItems.stockReserved, true)),
  );
  for (const item of items) await release(scope, item.variantId, item.quantity);
  await scope.update(
    payments,
    { status: 'expired' },
    and(eq(payments.orderId, orderId), eq(payments.status, 'pending')),
  );
  return closed;
}

/** Kedaluwarsakan pesanan situs ini yang lewat batas bayar (dipanggil berkala/oportunis). */
export async function expireOverdueOrders(
  scope: SiteScope,
  now: Date,
  limit = 20,
): Promise<number> {
  const overdue = await scope.findMany(
    orders,
    and(eq(orders.status, 'pending_payment'), lt(orders.expiresAt, now)),
    { limit, orderBy: asc(orders.expiresAt) },
  );
  let n = 0;
  for (const o of overdue) if (await closeUnpaidOrder(scope, o.id, 'expired', now)) n++;
  return n;
}

/** Jumlah per varian di pesanan-pesanan ini (untuk ringkasan admin nanti). */
export async function orderItemsFor(scope: SiteScope, orderIds: string[]): Promise<OrderItem[]> {
  if (orderIds.length === 0) return [];
  return scope.findMany(orderItems, inArray(orderItems.orderId, orderIds), {
    orderBy: asc(orderItems.position),
  });
}

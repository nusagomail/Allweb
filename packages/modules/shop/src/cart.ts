/**
 * Keranjang (ADR 0036): disimpan di cookie pembeli, bukan di database. Isinya hanya id varian
 * + jumlah; nama, harga, dan stok SELALU dibaca ulang dari database (cookie tidak dipercaya).
 * Dengan begitu tidak ada penulisan D1 selama pengunjung sekadar melihat-lihat.
 */
import {
  productMedia,
  products,
  productTranslations,
  productVariants,
  type Locale,
  type SiteScope,
} from '@allweb/db';
import { and, asc, eq, inArray, isNotNull, lte } from 'drizzle-orm';
import { z } from 'zod';

import { isAvailable, variantName } from './queries';

export const CART_COOKIE = 'allweb_cart';
export const MAX_CART_LINES = 20;
export const MAX_QUANTITY = 99;
/** Umur cookie keranjang (detik). */
export const CART_MAX_AGE = 30 * 24 * 60 * 60;

export interface CartLine {
  variantId: string;
  quantity: number;
}

const cartSchema = z
  .array(
    z.tuple([
      z
        .string()
        .min(1)
        .max(64)
        .regex(/^[\w-]+$/),
      z.number().int().min(1).max(MAX_QUANTITY),
    ]),
  )
  .max(MAX_CART_LINES);

function toBase64Url(text: string): string {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): string | null {
  try {
    const bin = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

/** Isi cookie → baris keranjang. Rusak/asing → keranjang kosong (tidak error). */
export function parseCart(value: string | null | undefined): CartLine[] {
  if (!value || value.length > 4000) return [];
  const json = fromBase64Url(value);
  if (!json) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  const parsed = cartSchema.safeParse(raw);
  if (!parsed.success) return [];
  return normalizeCart(parsed.data.map(([variantId, quantity]) => ({ variantId, quantity })));
}

export function serializeCart(lines: readonly CartLine[]): string {
  return toBase64Url(JSON.stringify(normalizeCart(lines).map((l) => [l.variantId, l.quantity])));
}

/** Gabungkan baris ganda, batasi jumlah & banyak baris. */
export function normalizeCart(lines: readonly CartLine[]): CartLine[] {
  const merged = new Map<string, number>();
  for (const l of lines) {
    if (l.quantity <= 0) continue;
    merged.set(l.variantId, Math.min(MAX_QUANTITY, (merged.get(l.variantId) ?? 0) + l.quantity));
  }
  return [...merged]
    .slice(0, MAX_CART_LINES)
    .map(([variantId, quantity]) => ({ variantId, quantity }));
}

export type CartAction =
  | { kind: 'add'; variantId: string; quantity: number }
  | { kind: 'set'; variantId: string; quantity: number }
  | { kind: 'remove'; variantId: string }
  | { kind: 'clear' };

export const cartActionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('add'),
    variantId: z.string().min(1).max(64),
    quantity: z.coerce.number().int().min(1).max(MAX_QUANTITY).default(1),
  }),
  z.object({
    kind: z.literal('set'),
    variantId: z.string().min(1).max(64),
    quantity: z.coerce.number().int().min(0).max(MAX_QUANTITY),
  }),
  z.object({ kind: z.literal('remove'), variantId: z.string().min(1).max(64) }),
  z.object({ kind: z.literal('clear') }),
]);

export function applyCartAction(lines: readonly CartLine[], action: CartAction): CartLine[] {
  switch (action.kind) {
    case 'add':
      return normalizeCart([...lines, { variantId: action.variantId, quantity: action.quantity }]);
    case 'set':
      return normalizeCart(
        lines.map((l) =>
          l.variantId === action.variantId ? { ...l, quantity: action.quantity } : l,
        ),
      );
    case 'remove':
      return lines.filter((l) => l.variantId !== action.variantId);
    case 'clear':
      return [];
  }
}

// ---- Baca ulang dari database --------------------------------------------------------

export interface ResolvedCartLine {
  variantId: string;
  productId: string;
  slug: string;
  productName: string;
  variantName: string | null;
  sku: string | null;
  imageId: string | null;
  unitPrice: number;
  /** Jumlah yang bisa dibeli (sudah dibatasi stok). */
  quantity: number;
  /** Jumlah yang diminta di cookie (bisa lebih besar dari stok). */
  requested: number;
  /** Sisa stok; null = tidak dilacak. */
  stock: number | null;
  lineTotal: number;
}

export interface ResolvedCart {
  lines: ResolvedCartLine[];
  subtotal: number;
  /** Ada baris yang dibuang (produk hilang/habis) atau jumlahnya dikurangi karena stok. */
  adjusted: boolean;
  /** Baris yang tersisa, untuk ditulis ulang ke cookie. */
  normalized: CartLine[];
}

/**
 * Baris keranjang yang masih bisa dibeli: produk tampil (terbit, waktunya lewat, ada
 * terjemahan di bahasa ini), varian aktif, dan stok cukup.
 */
export async function resolveCart(
  scope: SiteScope,
  lines: readonly CartLine[],
  opts: { locale: Locale; now: Date },
): Promise<ResolvedCart> {
  if (lines.length === 0) return { lines: [], subtotal: 0, adjusted: false, normalized: [] };
  const ids = lines.map((l) => l.variantId);
  const variants = await scope.findMany(
    productVariants,
    and(inArray(productVariants.id, ids), eq(productVariants.active, true)),
  );
  const productIds = [...new Set(variants.map((v) => v.productId))];
  const [prods, trs, imgs] = productIds.length
    ? await Promise.all([
        scope.findMany(
          products,
          and(
            inArray(products.id, productIds),
            eq(products.status, 'published'),
            isNotNull(products.publishedAt),
            lte(products.publishedAt, opts.now),
          ),
        ),
        scope.findMany(
          productTranslations,
          and(
            inArray(productTranslations.productId, productIds),
            eq(productTranslations.locale, opts.locale),
          ),
        ),
        scope.findMany(productMedia, inArray(productMedia.productId, productIds), {
          orderBy: [asc(productMedia.position), asc(productMedia.mediaId)],
        }),
      ])
    : [[], [], []];

  let adjusted = false;
  const out: ResolvedCartLine[] = [];
  for (const line of lines) {
    const v = variants.find((x) => x.id === line.variantId);
    const p = v ? prods.find((x) => x.id === v.productId) : undefined;
    const tr = v ? trs.find((x) => x.productId === v.productId) : undefined;
    if (!v || !p || !tr || !isAvailable(v)) {
      adjusted = true;
      continue;
    }
    const quantity = v.stock === null ? line.quantity : Math.min(line.quantity, v.stock);
    if (quantity !== line.quantity) adjusted = true;
    out.push({
      variantId: v.id,
      productId: p.id,
      slug: p.slug,
      productName: tr.name,
      variantName: variantName(v.name, opts.locale),
      sku: v.sku,
      imageId: imgs.find((i) => i.productId === p.id)?.mediaId ?? null,
      unitPrice: v.price,
      quantity,
      requested: line.quantity,
      stock: v.stock,
      lineTotal: v.price * quantity,
    });
  }
  return {
    lines: out,
    subtotal: out.reduce((sum, l) => sum + l.lineTotal, 0),
    adjusted,
    normalized: out.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
  };
}

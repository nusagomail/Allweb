/**
 * URL toko (ADR 0034, 0036). Path di sini TANPA prefix bahasa (sudah dilepas middleware).
 *   /shop                 katalog, halaman 1
 *   /shop/page/<n>        katalog, halaman n (n ≥ 2)
 *   /shop/<slug>          detail produk
 *   /shop/cart            keranjang (tidak di-cache)
 *   /shop/checkout        data pembeli (tidak di-cache)
 *   /shop/order/<id>      status pesanan (butuh `?t=<token>`, tidak di-cache)
 */
export const SHOP_BASE = '/shop';
export const PRODUCTS_PER_PAGE = 12;

/** Segmen yang dipakai toko sendiri, jadi tidak boleh menjadi slug produk. */
export const RESERVED_PRODUCT_SLUGS: readonly string[] = ['page', 'cart', 'checkout', 'order'];

export type ShopRoute =
  | { kind: 'index'; page: number }
  | { kind: 'product'; slug: string }
  | { kind: 'cart' }
  | { kind: 'checkout' }
  | { kind: 'order'; id: string };

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
// Halaman ≥ 2 tanpa nol di depan; /page/1 sengaja tidak dikenali (URL kanonik = tanpa /page).
const PAGE = '(?:/page/([2-9]|[1-9]\\d{1,3}))?';
const INDEX = new RegExp(`^/shop${PAGE}$`);
const PRODUCT = new RegExp(`^/shop/(${SLUG})$`);
const ORDER = /^\/shop\/order\/([0-9a-f-]{36})$/;

export function matchShopRoute(path: string): ShopRoute | null {
  if (path.length > 200) return null;
  const index = INDEX.exec(path);
  if (index) return { kind: 'index', page: Number(index[1] ?? 1) };
  if (path === '/shop/cart') return { kind: 'cart' };
  if (path === '/shop/checkout') return { kind: 'checkout' };
  const order = ORDER.exec(path);
  if (order?.[1]) return { kind: 'order', id: order[1] };
  const product = PRODUCT.exec(path);
  if (product?.[1] && !RESERVED_PRODUCT_SLUGS.includes(product[1])) {
    return { kind: 'product', slug: product[1] };
  }
  return null;
}

/** Path (tanpa prefix bahasa) untuk sebuah route toko. */
export function shopPath(route: ShopRoute): string {
  switch (route.kind) {
    case 'product':
      return `${SHOP_BASE}/${route.slug}`;
    case 'cart':
      return `${SHOP_BASE}/cart`;
    case 'checkout':
      return `${SHOP_BASE}/checkout`;
    case 'order':
      return `${SHOP_BASE}/order/${route.id}`;
    case 'index':
      return route.page > 1 ? `${SHOP_BASE}/page/${String(route.page)}` : SHOP_BASE;
  }
}

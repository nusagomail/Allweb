/**
 * URL toko (ADR 0034). Path di sini TANPA prefix bahasa (sudah dilepas middleware).
 *   /shop                 katalog, halaman 1
 *   /shop/page/<n>        katalog, halaman n (n ≥ 2)
 *   /shop/<slug>          detail produk
 */
export const SHOP_BASE = '/shop';
export const PRODUCTS_PER_PAGE = 12;

export type ShopRoute = { kind: 'index'; page: number } | { kind: 'product'; slug: string };

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
// Halaman ≥ 2 tanpa nol di depan; /page/1 sengaja tidak dikenali (URL kanonik = tanpa /page).
const PAGE = '(?:/page/([2-9]|[1-9]\\d{1,3}))?';
const INDEX = new RegExp(`^/shop${PAGE}$`);
const PRODUCT = new RegExp(`^/shop/(${SLUG})$`);

export function matchShopRoute(path: string): ShopRoute | null {
  if (path.length > 200) return null;
  const index = INDEX.exec(path);
  if (index) return { kind: 'index', page: Number(index[1] ?? 1) };
  const product = PRODUCT.exec(path);
  // "page" adalah segmen paginasi, bukan slug produk.
  if (product?.[1] && product[1] !== 'page') return { kind: 'product', slug: product[1] };
  return null;
}

/** Path (tanpa prefix bahasa) untuk sebuah route toko. */
export function shopPath(route: ShopRoute): string {
  if (route.kind === 'product') return `${SHOP_BASE}/${route.slug}`;
  return route.page > 1 ? `${SHOP_BASE}/page/${String(route.page)}` : SHOP_BASE;
}

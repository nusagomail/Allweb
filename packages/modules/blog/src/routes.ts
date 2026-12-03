/**
 * URL blog (ADR 0008). Path di sini TANPA prefix bahasa (sudah dilepas middleware).
 *   /blog                     daftar artikel, halaman 1
 *   /blog/page/<n>            daftar artikel, halaman n (n ≥ 2)
 *   /blog/<slug>              detail artikel
 *   /blog/category/<slug>[/page/<n>]
 *   /blog/tag/<slug>[/page/<n>]
 */
export const BLOG_BASE = '/blog';
export const POSTS_PER_PAGE = 10;

export type BlogRoute =
  | { kind: 'index'; page: number }
  | { kind: 'post'; slug: string }
  | { kind: 'category'; slug: string; page: number }
  | { kind: 'tag'; slug: string; page: number };

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
// Halaman ≥ 2 tanpa nol di depan; /page/1 sengaja tidak dikenali (URL kanonik = tanpa /page).
const PAGE = '(?:/page/([2-9]|[1-9]\\d{1,3}))?';

const patterns: [RegExp, (m: RegExpExecArray) => BlogRoute][] = [
  [new RegExp(`^/blog${PAGE}$`), (m) => ({ kind: 'index', page: Number(m[1] ?? 1) })],
  [
    new RegExp(`^/blog/category/(${SLUG})${PAGE}$`),
    (m) => ({ kind: 'category', slug: m[1] ?? '', page: Number(m[2] ?? 1) }),
  ],
  [
    new RegExp(`^/blog/tag/(${SLUG})${PAGE}$`),
    (m) => ({ kind: 'tag', slug: m[1] ?? '', page: Number(m[2] ?? 1) }),
  ],
  [new RegExp(`^/blog/(${SLUG})$`), (m) => ({ kind: 'post', slug: m[1] ?? '' })],
];

export function matchBlogRoute(path: string): BlogRoute | null {
  if (path.length > 300) return null;
  for (const [re, build] of patterns) {
    const m = re.exec(path);
    if (m) return build(m);
  }
  return null;
}

const withPage = (base: string, page: number) => (page > 1 ? `${base}/page/${String(page)}` : base);

/** Path (tanpa prefix bahasa) untuk sebuah route blog. */
export function blogPath(route: BlogRoute): string {
  switch (route.kind) {
    case 'index':
      return withPage(BLOG_BASE, route.page);
    case 'post':
      return `${BLOG_BASE}/${route.slug}`;
    case 'category':
      return withPage(`${BLOG_BASE}/category/${route.slug}`, route.page);
    case 'tag':
      return withPage(`${BLOG_BASE}/tag/${route.slug}`, route.page);
  }
}

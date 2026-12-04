/**
 * Generator SQL konten demo (halaman, blog, media) untuk satu situs. Hasilnya disimpan di
 * `seed/content-*.sql` dan dicek tes (`test/seed.test.ts`): jalankan
 * `UPDATE_SEED=1 pnpm --filter @allweb/db test` setelah mengubah file ini.
 *
 * PERINGATAN: SQL diawali penghapusan SEMUA konten situs tersebut (agar idempoten).
 * Hanya untuk situs demo lokal/staging.
 */
import { DEMO_BLOCKS, DEMO_MEDIA_IDS } from '@allweb/blocks/demo';

type Locale = 'id' | 'en';
type Json = unknown;

const q = (v: string | number | boolean | null): string => {
  if (v === null) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? '1' : '0';
  return `'${v.replace(/'/g, "''")}'`;
};

function insert(table: string, rows: Record<string, string | number | boolean | null>[]): string {
  if (rows.length === 0) return '';
  const cols = Object.keys(rows[0] ?? {});
  const values = rows.map((r) => `  (${cols.map((c) => q(r[c] ?? null)).join(', ')})`).join(',\n');
  return `INSERT INTO ${table} (${cols.join(', ')}) VALUES\n${values};\n`;
}

// ---- Rich text helpers -------------------------------------------------------
const text = (t: string, marks?: Json[]) => ({
  type: 'text',
  text: t,
  ...(marks ? { marks } : {}),
});
const p = (...content: Json[]) => ({ type: 'paragraph', content });
const h = (level: 2 | 3, t: string) => ({ type: 'heading', attrs: { level }, content: [text(t)] });
const ul = (...items: string[]) => ({
  type: 'bulletList',
  content: items.map((i) => ({ type: 'listItem', content: [p(text(i))] })),
});
const doc = (...content: Json[]) => ({ type: 'doc', content });

const DAY = 86_400_000;
const BASE_TIME = Date.UTC(2026, 9, 1, 2, 0, 0); // 1 Okt 2026 09:00 WIB
const FUTURE = Date.UTC(2099, 0, 1);

export interface SeedOptions {
  siteId: string;
  /** Prefix id baris (unik per situs dalam satu database). */
  key: string;
  /** Konten lengkap (semua blok, blog, media) atau beranda sederhana saja. */
  full: boolean;
}

const MEDIA_FILES: [keyof typeof DEMO_MEDIA_IDS, string, number, number, Record<Locale, string>][] =
  [
    [
      'hero',
      'hero.svg',
      1200,
      675,
      { id: 'Ilustrasi pegunungan saat fajar', en: 'Illustration of mountains at dawn' },
    ],
    ['photo1', 'foto-1.svg', 800, 600, { id: 'Bentuk abstrak biru', en: 'Abstract blue shapes' }],
    ['photo2', 'foto-2.svg', 800, 600, { id: 'Bentuk abstrak hijau', en: 'Abstract green shapes' }],
    [
      'photo3',
      'foto-3.svg',
      800,
      600,
      { id: 'Bentuk abstrak jingga', en: 'Abstract orange shapes' },
    ],
    ['person', 'orang.svg', 96, 96, { id: '', en: '' }],
    ['logo', 'logo.svg', 160, 48, { id: 'Logo mitra', en: 'Partner logo' }],
  ];

/** Kunci R2 tiap file demo untuk situs ini (dipakai juga skrip unggah media). */
export function demoMediaKeys(siteId: string): { file: string; key: string }[] {
  return MEDIA_FILES.map(([, file]) => ({ file, key: `${siteId}/demo/${file}` }));
}

export function buildContentSeed({ siteId, key, full }: SeedOptions): string {
  const id = (name: string) => `${key}-${name}`;
  const site = { site_id: siteId };
  const out: string[] = [
    `-- Konten demo situs ${siteId} (dihasilkan seed/content.ts, JANGAN diedit manual).`,
    `DELETE FROM posts WHERE site_id = ${q(siteId)};`,
    `DELETE FROM pages WHERE site_id = ${q(siteId)};`,
    `DELETE FROM categories WHERE site_id = ${q(siteId)};`,
    `DELETE FROM tags WHERE site_id = ${q(siteId)};`,
    `DELETE FROM authors WHERE site_id = ${q(siteId)};`,
    `DELETE FROM media WHERE site_id = ${q(siteId)};`,
    `DELETE FROM redirects WHERE site_id = ${q(siteId)};`,
    `DELETE FROM navigation WHERE site_id = ${q(siteId)};`,
    '',
  ];

  if (!full) {
    out.push(
      insert('pages', [
        {
          id: id('page-home'),
          ...site,
          slug: 'home',
          status: 'published',
          published_at: BASE_TIME,
        },
      ]),
      insert(
        'page_translations',
        (['en', 'id'] as const).map((locale) => ({
          page_id: id('page-home'),
          ...site,
          locale,
          title: locale === 'en' ? 'Home' : 'Beranda',
          blocks: JSON.stringify([
            {
              id: 'hero',
              type: 'hero',
              v: 1,
              data: {
                heading: locale === 'en' ? 'Welcome to Demo B' : 'Selamat datang di Demo B',
                subheading:
                  locale === 'en'
                    ? 'A second site served by the same Worker.'
                    : 'Situs kedua yang dilayani Worker yang sama.',
              },
            },
          ]),
        })),
      ),
    );
    return out.join('\n');
  }

  // ---- Media ----
  out.push(
    insert(
      'media',
      MEDIA_FILES.map(([name, file, width, height, alt]) => ({
        id: DEMO_MEDIA_IDS[name],
        ...site,
        r2_key: `${siteId}/demo/${file}`,
        mime: 'image/svg+xml',
        size: 0,
        width,
        height,
        alt: JSON.stringify(alt),
        folder: 'demo',
      })),
    ),
  );

  // ---- Halaman ----
  const pageRows = [
    { id: id('page-home'), slug: 'home', status: 'published', published_at: BASE_TIME },
    { id: id('page-tentang'), slug: 'tentang', status: 'published', published_at: BASE_TIME },
    { id: id('page-rahasia'), slug: 'rahasia', status: 'draft', published_at: null },
    { id: id('page-nanti'), slug: 'nanti', status: 'published', published_at: FUTURE },
  ];
  out.push(
    insert(
      'pages',
      pageRows.map((r) => ({ ...r, ...site })),
    ),
  );

  const about = (locale: Locale) => [
    {
      id: 'isi',
      type: 'rich_text',
      v: 1,
      data: {
        doc:
          locale === 'id'
            ? doc(
                p(text('Kami tim kecil yang membangun situs cepat untuk usaha lokal.')),
                h(2, 'Nilai kami'),
                ul('Jujur', 'Rapi', 'Cepat'),
              )
            : doc(
                p(text('We are a small team building fast sites for local businesses.')),
                h(2, 'Our values'),
                ul('Honest', 'Tidy', 'Fast'),
              ),
      },
    },
    {
      id: 'faq',
      type: 'faq',
      v: 1,
      data: {
        items: [
          locale === 'id'
            ? { question: 'Di mana kantor kalian?', answer: 'Di Jakarta.' }
            : { question: 'Where is your office?', answer: 'In Jakarta.' },
        ],
      },
    },
  ];
  out.push(
    insert('page_translations', [
      ...(['id', 'en'] as const).map((locale) => ({
        page_id: id('page-home'),
        ...site,
        locale,
        title: locale === 'id' ? 'Beranda' : 'Home',
        blocks: JSON.stringify(DEMO_BLOCKS[locale]),
        seo_title: null,
        seo_description: null,
      })),
      // "Tentang" sengaja hanya punya beberapa bahasa → uji pemilih bahasa.
      ...(['id', 'en'] as const).map((locale) => ({
        page_id: id('page-tentang'),
        ...site,
        locale,
        title: locale === 'id' ? 'Tentang kami' : 'About us',
        blocks: JSON.stringify(about(locale)),
        seo_title: null,
        seo_description:
          locale === 'id' ? 'Profil singkat tim kami.' : 'A short profile of our team.',
      })),
      ...(['rahasia', 'nanti'] as const).map((slug) => ({
        page_id: id(`page-${slug}`),
        ...site,
        locale: 'id',
        title: slug === 'rahasia' ? 'Draf rahasia' : 'Terbit nanti',
        blocks: '[]',
        seo_title: null,
        seo_description: null,
      })),
    ]),
  );

  // ---- Blog ----
  out.push(
    insert('authors', [
      {
        id: id('author-sari'),
        ...site,
        name: 'Sari Wulandari',
        bio: JSON.stringify({ id: 'Penulis dan desainer web.', en: 'Writer and web designer.' }),
        avatar_media_id: DEMO_MEDIA_IDS.person,
        links: JSON.stringify([{ label: 'Portofolio', url: 'https://example.com/sari' }]),
      },
    ]),
    insert('categories', [
      {
        id: id('cat-tips'),
        ...site,
        slug: 'tips',
        name: JSON.stringify({ id: 'Tips', en: 'Tips' }),
      },
      {
        id: id('cat-berita'),
        ...site,
        slug: 'berita',
        name: JSON.stringify({ id: 'Berita', en: 'News' }),
      },
    ]),
    insert('tags', [
      {
        id: id('tag-pemula'),
        ...site,
        slug: 'pemula',
        name: JSON.stringify({ id: 'Pemula', en: 'Beginner' }),
      },
      {
        id: id('tag-desain'),
        ...site,
        slug: 'desain',
        name: JSON.stringify({ id: 'Desain', en: 'Design' }),
      },
    ]),
  );

  interface PostSeed {
    slug: string;
    status: 'draft' | 'published';
    at: number | null;
    /** Waktu perubahan terakhir; default = waktu terbit (stabil untuk tes). */
    updated?: number;
    cover?: string;
    tr: Partial<Record<Locale, { title: string; excerpt: string; content: Json; faq?: Json[] }>>;
    cats: string[];
    tags: string[];
  }
  const posts: PostSeed[] = [
    {
      slug: 'memulai-situs-pertama',
      status: 'published',
      at: BASE_TIME + 40 * DAY,
      updated: BASE_TIME + 43 * DAY,
      cover: DEMO_MEDIA_IDS.photo1,
      cats: ['tips'],
      tags: ['pemula', 'desain'],
      tr: {
        id: {
          title: 'Memulai situs pertama',
          excerpt: 'Langkah singkat menyiapkan situs baru.',
          content: doc(
            p(text('Membuat situs tidak harus rumit. Ikuti langkah berikut.')),
            h(2, 'Langkah-langkah'),
            ul('Tentukan tujuan situs', 'Pilih tema', 'Isi halaman dengan blok'),
            h(2, 'Butuh bantuan?'),
            p(
              text('Silakan '),
              text('hubungi kami', [{ type: 'link', attrs: { href: '/#kontak' } }]),
              text('.'),
            ),
          ),
          faq: [{ question: 'Berapa lama membuat situs?', answer: 'Biasanya satu hari.' }],
        },
        en: {
          title: 'Starting your first site',
          excerpt: 'Quick steps to set up a new site.',
          content: doc(
            p(text('Building a site does not have to be hard. Follow these steps.')),
            h(2, 'Steps'),
            ul('Decide the goal of the site', 'Pick a theme', 'Fill pages with blocks'),
          ),
          faq: [{ question: 'How long does it take?', answer: 'Usually one day.' }],
        },
      },
    },
    {
      slug: 'hanya-indonesia',
      status: 'published',
      at: BASE_TIME + 39 * DAY,
      cats: ['berita'],
      tags: [],
      tr: {
        id: {
          title: 'Artikel khusus bahasa Indonesia',
          excerpt: 'Artikel ini belum diterjemahkan.',
          content: doc(p(text('Belum ada versi bahasa Inggris.'))),
        },
      },
    },
    {
      slug: 'terjadwal',
      status: 'published',
      at: FUTURE,
      cats: ['tips'],
      tags: [],
      tr: { id: { title: 'Artikel terjadwal', excerpt: 'Belum terbit.', content: doc() } },
    },
    {
      slug: 'draf',
      status: 'draft',
      at: null,
      cats: [],
      tags: [],
      tr: { id: { title: 'Artikel draf', excerpt: 'Belum terbit.', content: doc() } },
    },
    // Artikel pengisi agar daftar punya 2 halaman (10 per halaman).
    ...Array.from({ length: 10 }, (_, i): PostSeed => {
      const n = i + 1;
      return {
        slug: `catatan-${String(n)}`,
        status: 'published',
        at: BASE_TIME + (30 - n) * DAY,
        ...(n % 3 === 0 ? { cover: DEMO_MEDIA_IDS.photo2 } : {}),
        cats: n % 2 === 0 ? ['tips'] : ['berita'],
        tags: n === 1 ? ['pemula'] : [],
        tr: {
          id: {
            title: `Catatan ke-${String(n)}`,
            excerpt: `Ringkasan catatan ke-${String(n)}.`,
            content: doc(p(text(`Isi catatan ke-${String(n)}.`))),
          },
          en: {
            title: `Note #${String(n)}`,
            excerpt: `Summary of note #${String(n)}.`,
            content: doc(p(text(`Body of note #${String(n)}.`))),
          },
        },
      };
    }),
  ];

  out.push(
    insert(
      'posts',
      posts.map((post) => ({
        id: id(`post-${post.slug}`),
        ...site,
        slug: post.slug,
        author_id: id('author-sari'),
        cover_media_id: post.cover ?? null,
        status: post.status,
        published_at: post.at,
        updated_at: post.updated ?? post.at ?? BASE_TIME,
      })),
    ),
    insert(
      'post_translations',
      posts.flatMap((post) =>
        (Object.entries(post.tr) as [Locale, NonNullable<PostSeed['tr'][Locale]>][]).map(
          ([locale, tr]) => ({
            post_id: id(`post-${post.slug}`),
            ...site,
            locale,
            title: tr.title,
            excerpt: tr.excerpt,
            content: JSON.stringify(tr.content),
            faq: JSON.stringify(tr.faq ?? []),
            updated_at: post.updated ?? post.at ?? BASE_TIME,
          }),
        ),
      ),
    ),
    insert(
      'post_categories',
      posts.flatMap((post) =>
        post.cats.map((c) => ({
          post_id: id(`post-${post.slug}`),
          category_id: id(`cat-${c}`),
          ...site,
        })),
      ),
    ),
    insert(
      'post_tags',
      posts.flatMap((post) =>
        post.tags.map((t) => ({
          post_id: id(`post-${post.slug}`),
          tag_id: id(`tag-${t}`),
          ...site,
        })),
      ),
    ),
    // Contoh redirect (dikelola admin di tugas 15): URL lama → halaman baru.
    insert('redirects', [
      {
        id: id('redirect-lama'),
        ...site,
        from_path: '/profil-lama',
        to_path: '/tentang',
        code: 301,
      },
      { id: id('redirect-promo'), ...site, from_path: '/promo', to_path: '/blog', code: 302 },
    ]),
    // Contoh menu header (dikelola admin, ADR 0017). Path tanpa prefix bahasa.
    insert('navigation', [
      {
        id: id('nav-header-id'),
        ...site,
        locale: 'id',
        location: 'header',
        items: JSON.stringify([
          { label: 'Beranda', href: '/' },
          { label: 'Tentang kami', href: '/tentang' },
          {
            label: 'Blog',
            href: '/blog',
            children: [
              { label: 'Tips', href: '/blog/category/tips' },
              { label: 'Berita', href: '/blog/category/berita' },
            ],
          },
        ]),
      },
      {
        id: id('nav-header-en'),
        ...site,
        locale: 'en',
        location: 'header',
        items: JSON.stringify([
          { label: 'Home', href: '/' },
          { label: 'About us', href: '/tentang' },
          { label: 'Blog', href: '/blog' },
        ]),
      },
    ]),
  );
  return out.join('\n');
}

/** Semua file seed yang dihasilkan: nama file → isi. */
export function generatedSeeds(): Record<string, string> {
  return {
    'content-local.sql':
      buildContentSeed({
        siteId: '00000000-0000-4000-8000-00000000000a',
        key: 'demo-a',
        full: true,
      }) +
      '\n' +
      buildContentSeed({
        siteId: '00000000-0000-4000-8000-00000000000b',
        key: 'demo-b',
        full: false,
      }),
    'content-staging.sql': buildContentSeed({
      siteId: '5a000000-0000-4000-8000-000000000001',
      key: 'demo-staging',
      full: true,
    }),
  };
}

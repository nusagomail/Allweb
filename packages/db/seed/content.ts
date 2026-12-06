/**
 * Generator SQL konten demo (halaman, blog, media, produk toko) untuk satu situs. Hasilnya disimpan di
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
    [
      'video',
      'video.mp4',
      640,
      360,
      { id: 'Gradasi warna biru yang bergerak', en: 'Moving blue colour gradient' },
    ],
  ];

const mimeOf = (file: string) => (file.endsWith('.mp4') ? 'video/mp4' : 'image/svg+xml');

/** Kunci R2 tiap file demo untuk situs ini (dipakai juga skrip unggah media). */
export function demoMediaKeys(siteId: string): { file: string; key: string }[] {
  return MEDIA_FILES.map(([, file]) => ({ file, key: `${siteId}/demo/${file}` }));
}

function wipe(siteId: string): string[] {
  return [
    `-- Konten demo situs ${siteId} (dihasilkan seed/content.ts, JANGAN diedit manual).`,
    `DELETE FROM posts WHERE site_id = ${q(siteId)};`,
    `DELETE FROM pages WHERE site_id = ${q(siteId)};`,
    `DELETE FROM categories WHERE site_id = ${q(siteId)};`,
    `DELETE FROM tags WHERE site_id = ${q(siteId)};`,
    `DELETE FROM authors WHERE site_id = ${q(siteId)};`,
    `DELETE FROM products WHERE site_id = ${q(siteId)};`,
    `DELETE FROM media WHERE site_id = ${q(siteId)};`,
    `DELETE FROM redirects WHERE site_id = ${q(siteId)};`,
    `DELETE FROM navigation WHERE site_id = ${q(siteId)};`,
    '',
  ];
}

export function buildContentSeed({ siteId, key, full }: SeedOptions): string {
  const id = (name: string) => `${key}-${name}`;
  const site = { site_id: siteId };
  const out = wipe(siteId);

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
        mime: mimeOf(file),
        size: 0,
        width,
        height,
        alt: JSON.stringify(alt),
        folder: 'demo',
        name: file,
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
  out.push(...shopSeed(siteId, id));
  return out.join('\n');
}

// ---- Demo kedua: penginapan pesisir (tema Samudra, ADR 0019/0020) --------------------
const PESISIR = {
  id: {
    title: 'Beranda',
    hero: 'Penginapan kecil di tepi Laut Jawa',
    heroSub:
      'Enam kamar menghadap laut, sarapan dari tangkapan pagi, dan perahu ke pulau-pulau sekitar setiap hari.',
    ask: 'Tanya ketersediaan',
    rooms: 'Lihat kamar',
    about: 'Tentang kami',
    aboutBody:
      'Rumah Pesisir dikelola satu keluarga nelayan sejak 2012. Kami tinggal di sini, jadi kami tahu kapan laut tenang, di mana terumbu paling jernih, dan warung mana yang ikannya paling segar.',
    roomsTitle: 'Kamar',
    roomsIntro: 'Semua kamar berkipas angin laut, kelambu, dan kamar mandi dalam.',
    roomItems: [
      ['Kamar Dermaga', 'Dua orang, teras langsung ke pasir. Paling dekat dengan suara ombak.'],
      ['Kamar Bukit', 'Dua orang, lantai atas, jendela lebar menghadap matahari terbit.'],
      ['Rumah Keluarga', 'Empat orang, dua kamar tidur dan dapur kecil untuk masak sendiri.'],
    ],
    numbers: 'Sekilas',
    numberItems: [
      ['6', 'kamar menghadap laut'],
      ['3', 'pulau dalam 30 menit perahu'],
      ['2012', 'tahun kami mulai menerima tamu'],
    ],
    guests: 'Kata tamu',
    quote:
      'Bangun tidur langsung lihat laut, sarapan ikan bakar, sore snorkeling. Kami pasti kembali.',
    guestRole: 'Tamu dari Semarang',
    faq: 'Sebelum datang',
    faqItems: [
      ['Jam berapa check-in?', 'Mulai pukul 13.00. Check-out paling lambat pukul 11.00.'],
      [
        'Bagaimana cara ke sini?',
        'Dari dermaga kota, naik perahu umum sekitar 45 menit. Kami jemput di dermaga pulau.',
      ],
      ['Apakah ada sinyal internet?', 'Ada sinyal 4G di sebagian besar pulau, dan Wi-Fi di teras.'],
    ],
    ctaHeading: 'Musim tenang: April sampai Oktober',
    ctaText: 'Kamar cepat penuh di akhir pekan. Kirim tanggal rencana Anda, kami balas hari ini.',
    send: 'Kirim pertanyaan',
    contact: 'Tanya ketersediaan',
    contactIntro: 'Tulis tanggal datang, jumlah tamu, dan kamar yang diinginkan.',
  },
  en: {
    title: 'Home',
    hero: 'A small guesthouse on the Java Sea',
    heroSub:
      'Six sea-facing rooms, breakfast from the morning catch, and boats to nearby islands every day.',
    ask: 'Check availability',
    rooms: 'See the rooms',
    about: 'About us',
    aboutBody:
      'Rumah Pesisir has been run by one fishing family since 2012. We live here, so we know when the sea is calm, where the reef is clearest, and which stall has the freshest fish.',
    roomsTitle: 'Rooms',
    roomsIntro: 'Every room has a sea breeze, mosquito net, and private bathroom.',
    roomItems: [
      ['Jetty Room', 'Two guests, a terrace straight onto the sand. Closest to the waves.'],
      ['Hill Room', 'Two guests, upstairs, with a wide window facing the sunrise.'],
      ['Family House', 'Four guests, two bedrooms and a small kitchen for your own cooking.'],
    ],
    numbers: 'At a glance',
    numberItems: [
      ['6', 'sea-facing rooms'],
      ['3', 'islands within 30 minutes by boat'],
      ['2012', 'the year we welcomed our first guests'],
    ],
    guests: 'From our guests',
    quote:
      'Woke up to the sea, grilled fish for breakfast, snorkelling in the afternoon. We will be back.',
    guestRole: 'Guest from Semarang',
    faq: 'Before you come',
    faqItems: [
      ['What time is check-in?', 'From 1 pm. Check-out is by 11 am.'],
      [
        'How do I get there?',
        'From the town jetty, take the public boat for about 45 minutes. We meet you at the island jetty.',
      ],
      ['Is there internet?', 'There is 4G on most of the island, and Wi-Fi on the terrace.'],
    ],
    ctaHeading: 'Calm season: April to October',
    ctaText: 'Weekends fill up fast. Send us your dates and we will reply today.',
    send: 'Send a question',
    contact: 'Check availability',
    contactIntro: 'Tell us your arrival date, number of guests, and preferred room.',
  },
} as const;

function pesisirBlocks(locale: Locale): Json[] {
  const c = PESISIR[locale];
  return [
    {
      id: 'hero',
      type: 'hero',
      v: 1,
      data: {
        heading: c.hero,
        subheading: c.heroSub,
        actions: [
          { label: c.ask, href: '#kontak' },
          { label: c.rooms, href: '#kamar', style: 'secondary' },
        ],
      },
    },
    {
      id: 'tentang',
      type: 'rich_text',
      v: 1,
      data: { doc: doc(h(2, c.about), p(text(c.aboutBody))) },
    },
    {
      id: 'kamar',
      type: 'features',
      v: 1,
      data: {
        title: c.roomsTitle,
        intro: c.roomsIntro,
        items: c.roomItems.map(([title, body]) => ({ title, text: body })),
      },
    },
    {
      id: 'sekilas',
      type: 'stats',
      v: 1,
      data: {
        title: c.numbers,
        items: c.numberItems.map(([value, label]) => ({ value, label })),
      },
    },
    {
      id: 'tamu',
      type: 'testimonials',
      v: 1,
      data: {
        title: c.guests,
        items: [{ quote: c.quote, name: 'Dewi & Arif', role: c.guestRole }],
      },
    },
    {
      id: 'faq',
      type: 'faq',
      v: 1,
      data: { title: c.faq, items: c.faqItems.map(([question, answer]) => ({ question, answer })) },
    },
    {
      id: 'ajakan',
      type: 'cta',
      v: 1,
      data: { heading: c.ctaHeading, text: c.ctaText, action: { label: c.send, href: '#kontak' } },
    },
    { id: 'kontak', type: 'contact_form', v: 1, data: { title: c.contact, intro: c.contactIntro } },
  ];
}

/** Konten demo penginapan pesisir: satu beranda dua bahasa (tanpa media & blog). */
export function buildPesisirSeed({ siteId, key }: Omit<SeedOptions, 'full'>): string {
  const pageId = `${key}-page-home`;
  return [
    ...wipe(siteId),
    insert('pages', [
      { id: pageId, site_id: siteId, slug: 'home', status: 'published', published_at: BASE_TIME },
    ]),
    insert(
      'page_translations',
      (['id', 'en'] as const).map((locale) => ({
        page_id: pageId,
        site_id: siteId,
        locale,
        title: PESISIR[locale].title,
        blocks: JSON.stringify(pesisirBlocks(locale)),
      })),
    ),
  ].join('\n');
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
    // File terpisah: menerapkannya tidak menghapus konten "Situs Demo Staging".
    'content-staging-pesisir.sql': buildPesisirSeed({
      siteId: '5a000000-0000-4000-8000-000000000002',
      key: 'demo-pesisir',
    }),
  };
}

// ---- Toko (ADR 0034) ---------------------------------------------------------

interface DemoProduct {
  slug: string;
  status?: 'draft' | 'published';
  publishedAt?: number;
  names: Partial<Record<Locale, { name: string; summary: string; body: string }>>;
  images: (keyof typeof DEMO_MEDIA_IDS)[];
  variants: {
    key: string;
    name?: Partial<Record<Locale, string>>;
    sku?: string;
    price: number;
    compareAt?: number;
    stock?: number;
  }[];
}

const DEMO_PRODUCTS: DemoProduct[] = [
  {
    slug: 'kaos-pantai',
    names: {
      id: {
        name: 'Kaos Pantai',
        summary: 'Kaos katun ringan yang adem dipakai di tepi laut.',
        body: 'Dijahit dari katun combed 30s. Tersedia ukuran S dan L.',
      },
      en: {
        name: 'Beach Tee',
        summary: 'A light cotton tee that stays cool by the sea.',
        body: 'Made from 30s combed cotton. Available in S and L.',
      },
    },
    images: ['photo1', 'photo2'],
    variants: [
      { key: 's', name: { id: 'Ukuran S', en: 'Size S' }, sku: 'KAOS-S', price: 120000, stock: 0 },
      {
        key: 'l',
        name: { id: 'Ukuran L', en: 'Size L' },
        sku: 'KAOS-L',
        price: 150000,
        compareAt: 180000,
        stock: 3,
      },
    ],
  },
  {
    slug: 'kopi-pesisir',
    names: {
      id: {
        name: 'Kopi Pesisir 250 g',
        summary: 'Biji kopi robusta sangrai sedang dari kebun dekat pantai.',
        body: 'Cocok untuk tubruk maupun mesin espreso.',
      },
      en: {
        name: 'Coastal Coffee 250 g',
        summary: 'Medium-roast robusta beans from a seaside farm.',
        body: 'Great for pour-over or espresso.',
      },
    },
    images: ['photo3'],
    variants: [{ key: 'std', sku: 'KOPI-250', price: 85000 }],
  },
  {
    slug: 'tas-anyaman',
    names: {
      id: {
        name: 'Tas Anyaman',
        summary: 'Tas pandan anyaman tangan pengrajin lokal.',
        body: 'Setiap tas dibuat satu per satu.',
      },
    },
    images: [],
    variants: [{ key: 'std', price: 95000, stock: 0 }],
  },
  {
    slug: 'produk-draf',
    status: 'draft',
    names: { id: { name: 'Produk Draf', summary: 'Belum terbit.', body: '-' } },
    images: [],
    variants: [{ key: 'std', price: 1000 }],
  },
  {
    slug: 'produk-terjadwal',
    publishedAt: FUTURE,
    names: { id: { name: 'Produk Terjadwal', summary: 'Terbit nanti.', body: '-' } },
    images: [],
    variants: [{ key: 'std', price: 1000 }],
  },
];

function shopSeed(siteId: string, id: (name: string) => string): string[] {
  const site = { site_id: siteId };
  const pid = (slug: string) => id(`product-${slug}`);
  return [
    insert(
      'products',
      DEMO_PRODUCTS.map((p, i) => ({
        id: pid(p.slug),
        ...site,
        slug: p.slug,
        status: p.status ?? 'published',
        position: i,
        published_at: p.publishedAt ?? BASE_TIME,
      })),
    ),
    insert(
      'product_translations',
      DEMO_PRODUCTS.flatMap((prod) =>
        (
          Object.entries(prod.names) as [Locale, { name: string; summary: string; body: string }][]
        ).map(([locale, n]) => ({
          product_id: pid(prod.slug),
          ...site,
          locale,
          name: n.name,
          summary: n.summary,
          description: JSON.stringify(doc(p(text(n.body)))),
        })),
      ),
    ),
    insert(
      'product_variants',
      DEMO_PRODUCTS.flatMap((p) =>
        p.variants.map((v, i) => ({
          id: id(`variant-${p.slug}-${v.key}`),
          ...site,
          product_id: pid(p.slug),
          name: JSON.stringify(v.name ?? {}),
          sku: v.sku ?? null,
          price: v.price,
          compare_at_price: v.compareAt ?? null,
          stock: v.stock ?? null,
          position: i,
        })),
      ),
    ),
    insert(
      'product_media',
      DEMO_PRODUCTS.flatMap((p) =>
        p.images.map((name, i) => ({
          product_id: pid(p.slug),
          ...site,
          media_id: DEMO_MEDIA_IDS[name],
          position: i,
        })),
      ),
    ),
  ];
}

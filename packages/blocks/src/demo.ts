/**
 * Contoh isi beranda yang memakai SEMUA blok inti, untuk seed database demo
 * (packages/db/seed/content.ts) dan tes.
 */
import type { BlockInput } from './definitions';

type Locale = 'id' | 'en';

/** ID media contoh (baris `media` dibuat oleh seed database, file di packages/db/seed/media). */
export const DEMO_MEDIA_IDS = {
  hero: '00000000-0000-4000-8000-000000000001',
  photo1: '00000000-0000-4000-8000-000000000002',
  photo2: '00000000-0000-4000-8000-000000000003',
  photo3: '00000000-0000-4000-8000-000000000004',
  person: '00000000-0000-4000-8000-000000000005',
  logo: '00000000-0000-4000-8000-000000000006',
  video: '00000000-0000-4000-8000-000000000007',
} as const;
const M = DEMO_MEDIA_IDS;

const text = (t: string, marks?: { type: 'bold' | 'italic' }[]) => ({
  type: 'text' as const,
  text: t,
  ...(marks ? { marks } : {}),
});

const copy = {
  id: {
    heroHeading: 'Situs cepat, rapi, dan mudah dikelola',
    heroSub:
      'Contoh semua blok konten tema dasar. Halaman sungguhan nanti diisi dari dashboard admin.',
    start: 'Mulai sekarang',
    more: 'Pelajari lebih lanjut',
    richHeading: 'Tentang kami',
    richBody: 'Kami membangun banyak situs dari ',
    richBold: 'satu platform',
    richEnd: ', supaya setiap situs tetap cepat dan aman.',
    list: ['Ringan tanpa JavaScript berlebih', 'Mode terang dan gelap', 'Dua bahasa'],
    caption: 'Keterangan gambar contoh.',
    gallery: 'Galeri',
    galleryCaptions: ['Biru laut', 'Hijau daun', 'Jingga senja'],
    clip: 'Cuplikan',
    loan: 'Hitung cicilan',
    loanIntro: 'Geser jumlah pinjaman dan pilih jangka waktu untuk melihat perkiraan cicilan.',
    storyHeading: 'Bergerak secukupnya',
    storyText:
      'Bagian ini muncul halus saat digulir, tanpa JavaScript. Bila perangkat diatur untuk mengurangi gerakan, semuanya langsung tampil diam.',
    storyItems: [
      ['Ringan', 'Hanya CSS bawaan browser.'],
      ['Ramah', 'Menghormati pengaturan kurangi gerakan.'],
      ['Aman', 'Konten tetap terbaca di browser lama.'],
    ],
    clipCaption: 'Video pendek yang disimpan di media library situs ini.',
    features: 'Keunggulan',
    featuresIntro: 'Tiga hal yang membuat situs ini berbeda.',
    feat: [
      ['Cepat', 'Halaman dikirim dari edge terdekat dengan pengunjung.'],
      ['Aman', 'Konten divalidasi dan HTML selalu di-escape.'],
      ['Mudah', 'Isi halaman cukup disusun dari blok.'],
    ],
    stats: 'Dalam angka',
    statItems: [
      ['13', 'jenis blok'],
      ['2', 'bahasa'],
      ['0', 'flash saat ganti tema'],
    ],
    testimonials: 'Kata mereka',
    quote: 'Situs kami jadi jauh lebih cepat dan mudah diperbarui.',
    role: 'Pemilik toko',
    logos: 'Dipercaya oleh',
    faq: 'Pertanyaan umum',
    faqItems: [
      [
        'Apakah situs ini bisa dua bahasa?',
        'Bisa. Setiap situs punya bahasa utama dan bahasa tambahan.',
      ],
      [
        'Bagaimana dengan mode gelap?',
        'Otomatis mengikuti perangkat.\n\nPengunjung juga bisa memilih sendiri.',
      ],
    ],
    posts: 'Artikel terbaru',
    video: 'Video contoh',
    ctaHeading: 'Siap punya situs sendiri?',
    ctaText: 'Hubungi kami, kami bantu dari awal.',
    contact: 'Hubungi kami',
    contactIntro: 'Kirim pesan, kami balas secepatnya.',
  },
  en: {
    heroHeading: 'Fast, tidy, easy-to-manage sites',
    heroSub:
      'A sample of every content block in the base theme. Real pages will be filled from the admin dashboard.',
    start: 'Get started',
    more: 'Learn more',
    richHeading: 'About us',
    richBody: 'We build many sites from ',
    richBold: 'one platform',
    richEnd: ', so every site stays fast and secure.',
    list: ['Lightweight, no excess JavaScript', 'Light and dark mode', 'Two languages'],
    caption: 'Sample image caption.',
    gallery: 'Gallery',
    galleryCaptions: ['Ocean blue', 'Leaf green', 'Sunset orange'],
    clip: 'Clip',
    loan: 'Estimate your installment',
    loanIntro: 'Slide the loan amount and pick a term to see an estimated monthly payment.',
    storyHeading: 'Just enough motion',
    storyText:
      'This section fades in as you scroll, without JavaScript. If the device asks for reduced motion, everything simply appears still.',
    storyItems: [
      ['Light', 'Built-in browser CSS only.'],
      ['Considerate', 'Respects the reduced motion setting.'],
      ['Safe', 'Content stays readable in older browsers.'],
    ],
    clipCaption: 'A short video stored in this site’s media library.',
    features: 'Highlights',
    featuresIntro: 'Three things that make this site different.',
    feat: [
      ['Fast', 'Pages are served from the edge closest to visitors.'],
      ['Secure', 'Content is validated and HTML is always escaped.'],
      ['Easy', 'Pages are simply composed from blocks.'],
    ],
    stats: 'By the numbers',
    statItems: [
      ['13', 'block types'],
      ['2', 'languages'],
      ['0', 'flashes when switching theme'],
    ],
    testimonials: 'What people say',
    quote: 'Our site is now much faster and easier to update.',
    role: 'Shop owner',
    logos: 'Trusted by',
    faq: 'Frequently asked questions',
    faqItems: [
      [
        'Can the site be bilingual?',
        'Yes. Each site has a main language and additional languages.',
      ],
      [
        'What about dark mode?',
        'It follows the device automatically.\n\nVisitors can also choose it themselves.',
      ],
    ],
    posts: 'Latest articles',
    video: 'Sample video',
    ctaHeading: 'Ready for your own site?',
    ctaText: 'Get in touch, we will help from the start.',
    contact: 'Contact us',
    contactIntro: 'Send a message and we will reply soon.',
  },
} as const;

function build(locale: Locale): BlockInput[] {
  const c = copy[locale];
  return [
    {
      id: 'hero',
      type: 'hero',
      v: 1,
      data: {
        heading: c.heroHeading,
        subheading: c.heroSub,
        image: { mediaId: M.hero },
        actions: [
          { label: c.start, href: '#kontak' },
          { label: c.more, href: '#tentang', style: 'secondary' },
        ],
      },
    },
    {
      id: 'tentang',
      type: 'rich_text',
      v: 1,
      data: {
        doc: {
          type: 'doc',
          content: [
            { type: 'heading', attrs: { level: 2 }, content: [text(c.richHeading)] },
            {
              type: 'paragraph',
              content: [text(c.richBody), text(c.richBold, [{ type: 'bold' }]), text(c.richEnd)],
            },
            {
              type: 'bulletList',
              content: c.list.map((item) => ({
                type: 'listItem' as const,
                content: [{ type: 'paragraph' as const, content: [text(item)] }],
              })),
            },
          ],
        },
      },
    },
    {
      id: 'gambar',
      type: 'image',
      v: 1,
      data: { image: { mediaId: M.photo1 }, caption: c.caption },
    },
    {
      id: 'galeri',
      type: 'gallery',
      v: 1,
      data: {
        title: c.gallery,
        images: [
          { mediaId: M.photo1, caption: c.galleryCaptions[0] },
          { mediaId: M.photo2, caption: c.galleryCaptions[1] },
          { mediaId: M.photo3, caption: c.galleryCaptions[2] },
        ],
      },
    },
    {
      id: 'cerita',
      type: 'animated_section',
      v: 1,
      data: {
        heading: c.storyHeading,
        text: c.storyText,
        image: { mediaId: M.photo2 },
        items: c.storyItems.map(([title, body]) => ({ title, text: body })),
        effect: 'fade-up',
      },
    },
    {
      id: 'cuplikan',
      type: 'video',
      v: 1,
      data: {
        title: c.clip,
        video: { mediaId: M.video },
        poster: { mediaId: M.hero },
        caption: c.clipCaption,
      },
    },
    {
      id: 'fitur',
      type: 'features',
      v: 1,
      data: {
        title: c.features,
        intro: c.featuresIntro,
        items: c.feat.map(([title, body]) => ({ title, text: body })),
      },
    },
    {
      id: 'angka',
      type: 'stats',
      v: 1,
      data: { title: c.stats, items: c.statItems.map(([value, label]) => ({ value, label })) },
    },
    {
      id: 'testimoni',
      type: 'testimonials',
      v: 1,
      data: {
        title: c.testimonials,
        items: [{ quote: c.quote, name: 'Sari W.', role: c.role, photo: { mediaId: M.person } }],
      },
    },
    {
      id: 'logo',
      type: 'logo_cloud',
      v: 1,
      data: {
        title: c.logos,
        logos: [
          { image: { mediaId: M.logo, alt: 'Mitra A' } },
          { image: { mediaId: M.logo, alt: 'Mitra B' } },
          { image: { mediaId: M.logo, alt: 'Mitra C' } },
        ],
      },
    },
    {
      id: 'faq',
      type: 'faq',
      v: 1,
      data: { title: c.faq, items: c.faqItems.map(([question, answer]) => ({ question, answer })) },
    },
    { id: 'posts', type: 'post_list', v: 1, data: { title: c.posts, limit: 3 } },
    {
      id: 'video',
      type: 'embed',
      v: 1,
      data: { provider: 'youtube', videoId: 'aqz-KE-bpKQ', title: c.video },
    },
    {
      id: 'ajakan',
      type: 'cta',
      v: 1,
      data: {
        heading: c.ctaHeading,
        text: c.ctaText,
        action: { label: c.contact, href: '#kontak' },
      },
    },
    {
      id: 'kalkulator',
      type: 'tool',
      v: 1,
      data: {
        tool: 'loan_calculator',
        title: c.loan,
        intro: c.loanIntro,
        annualRate: 9.5,
        rateEditable: true,
        defaultAmount: 100_000_000,
        defaultTenorMonths: 24,
      },
    },
    { id: 'kontak', type: 'contact_form', v: 1, data: { title: c.contact, intro: c.contactIntro } },
  ];
}

export const DEMO_BLOCKS: Record<Locale, BlockInput[]> = { id: build('id'), en: build('en') };

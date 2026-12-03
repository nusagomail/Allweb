/**
 * Kamus string UI (bukan konten). Konten situs ada di database (`*_translations`).
 * `id` adalah sumber; `en` WAJIB punya kunci yang sama (dicek TypeScript lewat `satisfies`).
 */
const id = {
  'a11y.skipToContent': 'Langsung ke konten',
  'nav.home': 'Beranda',
  'nav.blog': 'Blog',
  'nav.contact': 'Kontak',
  'lang.label': 'Bahasa',
  'lang.name.id': 'Bahasa Indonesia',
  'lang.name.en': 'English',
  'theme.label': 'Mode tampilan',
  'theme.system': 'Sistem',
  'theme.light': 'Terang',
  'theme.dark': 'Gelap',
  'notFound.title': 'Halaman tidak ditemukan',
  'notFound.body': 'Maaf, halaman yang Anda cari tidak ada atau sudah dipindahkan.',
  'notFound.back': 'Kembali ke beranda',
  'footer.copyright': '© {year} {site}. Hak cipta dilindungi.',
  'demo.clicks': 'Islands aktif: diklik {count} kali',
} as const;

export type MessageKey = keyof typeof id;

const en = {
  'a11y.skipToContent': 'Skip to content',
  'nav.home': 'Home',
  'nav.blog': 'Blog',
  'nav.contact': 'Contact',
  'lang.label': 'Language',
  'lang.name.id': 'Bahasa Indonesia',
  'lang.name.en': 'English',
  'theme.label': 'Display mode',
  'theme.system': 'System',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'notFound.title': 'Page not found',
  'notFound.body': 'Sorry, the page you are looking for does not exist or has been moved.',
  'notFound.back': 'Back to home',
  'footer.copyright': '© {year} {site}. All rights reserved.',
  'demo.clicks': 'Islands active: clicked {count} times',
} as const satisfies Record<MessageKey, string>;

export const dictionaries = { id, en } as const;

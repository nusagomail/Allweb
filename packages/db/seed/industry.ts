/**
 * Situs bisnis "Multi…" (permintaan pemilik 2026-12-06, ADR 0042): satu situs per tema industri.
 * Menghasilkan `seed/industry-local.sql` (hostname `<alias>.localhost`, untuk E2E) dan
 * `seed/industry-staging.sql` (hostname `<alias>-allweb.nusagomail.workers.dev`, alamat sementara
 * dari Worker Previews). Dicek `test/seed.test.ts`: jalankan
 * `UPDATE_SEED=1 pnpm --filter @allweb/db test` setelah mengubah file ini.
 *
 * PERINGATAN: konten tiap situs diawali penghapusan SEMUA kontennya (agar idempoten). Setelah
 * pemilik mulai mengedit isi situs di admin, JANGAN terapkan ulang file ini ke staging.
 *
 * Isi sengaja tidak memuat klaim yang belum diverifikasi (jumlah klien, testimoni, alamat,
 * telepon): pemilik melengkapinya di admin.
 */

type Locale = 'id' | 'en';
const LOCALES = ['id', 'en'] as const;

const q = (v: string | number | null): string => {
  if (v === null) return 'NULL';
  if (typeof v === 'number') return String(v);
  return `'${v.replace(/'/g, "''")}'`;
};

function insert(table: string, rows: Record<string, string | number | null>[]): string {
  if (rows.length === 0) return '';
  const cols = Object.keys(rows[0] ?? {});
  const values = rows.map((r) => `  (${cols.map((c) => q(r[c] ?? null)).join(', ')})`).join(',\n');
  return `INSERT INTO ${table} (${cols.join(', ')}) VALUES\n${values};\n`;
}

const PUBLISHED_AT = Date.UTC(2026, 11, 6, 2, 0, 0); // 6 Des 2026 09:00 WIB

/** Isi beranda satu bahasa. Bagian opsional tidak dirender bila kosong. */
interface HomeCopy {
  title: string;
  hero: { heading: string; sub: string; primary: string; secondary: string };
  services: { title: string; intro: string; items: [string, string][] };
  process?: { title: string; intro?: string; items: [string, string][] };
  stats?: { title: string; items: [string, string][] };
  faq: { title: string; items: [string, string][] };
  cta: { heading: string; text: string; action: string };
  contact: { title: string; intro: string };
  nav: [string, string][];
}

export interface IndustrySite {
  id: string;
  slug: string;
  /** Nama preview Worker: alamat staging `<alias>-allweb.nusagomail.workers.dev`. */
  alias: string;
  name: string;
  theme: string;
  description: Record<Locale, string>;
  home: Record<Locale, HomeCopy>;
}

function homeBlocks(c: HomeCopy): unknown[] {
  const blocks: unknown[] = [
    {
      id: 'hero',
      type: 'hero',
      v: 1,
      data: {
        heading: c.hero.heading,
        subheading: c.hero.sub,
        align: 'start',
        actions: [
          { label: c.hero.primary, href: '#kontak', style: 'primary' },
          { label: c.hero.secondary, href: '#layanan', style: 'secondary' },
        ],
      },
    },
    {
      id: 'layanan',
      type: 'features',
      v: 1,
      data: {
        title: c.services.title,
        intro: c.services.intro,
        items: c.services.items.map(([title, text]) => ({ title, text })),
      },
    },
  ];
  if (c.process) {
    blocks.push({
      id: 'proses',
      type: 'features',
      v: 1,
      data: {
        title: c.process.title,
        ...(c.process.intro ? { intro: c.process.intro } : {}),
        items: c.process.items.map(([title, text]) => ({ title, text })),
      },
    });
  }
  if (c.stats) {
    blocks.push({
      id: 'angka',
      type: 'stats',
      v: 1,
      data: {
        title: c.stats.title,
        items: c.stats.items.map(([value, label]) => ({ value, label })),
      },
    });
  }
  blocks.push(
    {
      id: 'faq',
      type: 'faq',
      v: 1,
      data: {
        title: c.faq.title,
        items: c.faq.items.map(([question, answer]) => ({ question, answer })),
      },
    },
    {
      id: 'ajakan',
      type: 'cta',
      v: 1,
      data: {
        heading: c.cta.heading,
        text: c.cta.text,
        action: { label: c.cta.action, href: '#kontak', style: 'primary' },
      },
    },
    {
      id: 'kontak',
      type: 'contact_form',
      v: 1,
      data: { title: c.contact.title, intro: c.contact.intro },
    },
  );
  return blocks;
}

// ---- Multiweb: jasa pembuatan website (tema Kode) -----------------------------------------

const MULTIWEB: IndustrySite = {
  id: '1d000000-0000-4000-8000-000000000001',
  slug: 'multiweb',
  alias: 'multiweb',
  name: 'Multiweb',
  theme: 'kode',
  description: {
    id: 'Jasa pembuatan website company profile, toko online, dan aplikasi web untuk bisnis Indonesia.',
    en: 'Company profile websites, online stores, and web apps for Indonesian businesses.',
  },
  home: {
    id: {
      title: 'Beranda',
      hero: {
        heading: 'Website cepat dan rapi yang mendatangkan pelanggan',
        sub: 'Multiweb membangun website company profile, toko online, dan aplikasi web untuk bisnis Indonesia: dari rancangan sampai online, lengkap dengan SEO dan perawatan.',
        primary: 'Konsultasi gratis',
        secondary: 'Lihat layanan',
      },
      services: {
        title: 'Layanan kami',
        intro:
          'Pilih sesuai tahap bisnis Anda. Semua website kami responsif, aman, dan bisa Anda kelola sendiri.',
        items: [
          [
            'Website company profile',
            'Tampilkan profil, layanan, dan portofolio secara profesional supaya calon klien cepat percaya.',
          ],
          [
            'Toko online',
            'Katalog produk, keranjang, dan pembayaran transfer bank atau COD, tanpa potongan komisi marketplace.',
          ],
          [
            'Landing page kampanye',
            'Satu halaman untuk satu tujuan: pendaftaran, penjualan, atau pertanyaan lewat WhatsApp.',
          ],
          [
            'Aplikasi web sesuai kebutuhan',
            'Sistem pemesanan, dasbor internal, atau portal pelanggan yang mengikuti alur kerja Anda.',
          ],
          [
            'SEO & kecepatan',
            'Struktur halaman, meta, dan performa dioptimalkan supaya mudah ditemukan di Google dan mesin pencari AI.',
          ],
          [
            'Perawatan & keamanan',
            'Pembaruan rutin, cadangan data, SSL, dan pemantauan supaya website selalu menyala.',
          ],
        ],
      },
      process: {
        title: 'Cara kami bekerja',
        intro: 'Empat tahap yang jelas, dengan pratinjau yang bisa Anda cek di setiap langkah.',
        items: [
          [
            'Diskusi kebutuhan',
            'Kami pelajari bisnis, pelanggan, dan tujuan website Anda, lalu menyusun daftar halaman.',
          ],
          [
            'Rancangan & desain',
            'Tampilan dibuat untuk HP dan desktop, lalu disesuaikan dengan masukan Anda.',
          ],
          [
            'Pengembangan',
            'Website dibangun, diisi, dan diuji kecepatan, keamanan, serta SEO-nya.',
          ],
          [
            'Peluncuran & pendampingan',
            'Website online di domain Anda, dan tim Anda dilatih mengelola isinya.',
          ],
        ],
      },
      stats: {
        title: 'Standar setiap website',
        items: [
          ['< 2 dtk', 'target waktu muat halaman'],
          ['100%', 'tampilan responsif HP, tablet, desktop'],
          ['2 bahasa', 'Indonesia & Inggris siap pakai'],
          ['SSL', 'koneksi aman di setiap halaman'],
        ],
      },
      faq: {
        title: 'Pertanyaan yang sering diajukan',
        items: [
          [
            'Berapa lama pembuatan website?',
            'Website company profile umumnya selesai dalam 2–4 minggu, tergantung jumlah halaman dan kesiapan materi. Toko online dan aplikasi web dijadwalkan setelah diskusi kebutuhan.',
          ],
          [
            'Apakah saya bisa mengubah isi website sendiri?',
            'Bisa. Anda mendapat dasbor admin untuk mengubah teks, gambar, produk, dan artikel tanpa menyentuh kode.',
          ],
          [
            'Apakah sudah termasuk domain dan hosting?',
            'Kami bantu mendaftarkan domain dan menyiapkan hosting. Rinciannya dijelaskan di penawaran sebelum pekerjaan dimulai.',
          ],
          [
            'Bagaimana jika website bermasalah setelah online?',
            'Selama masa perawatan, kami memantau dan memperbaiki masalah teknis. Hubungi kami lewat formulir atau WhatsApp.',
          ],
        ],
      },
      cta: {
        heading: 'Siap punya website yang bekerja untuk bisnis Anda?',
        text: 'Ceritakan kebutuhan Anda. Kami balas dengan rancangan halaman dan perkiraan biaya.',
        action: 'Mulai konsultasi',
      },
      contact: {
        title: 'Konsultasi gratis',
        intro: 'Isi formulir di bawah ini. Tim kami membalas pada hari kerja berikutnya.',
      },
      nav: [
        ['Layanan', '/#layanan'],
        ['Proses', '/#proses'],
        ['FAQ', '/#faq'],
        ['Kontak', '/#kontak'],
      ],
    },
    en: {
      title: 'Home',
      hero: {
        heading: 'Fast, polished websites that bring in customers',
        sub: 'Multiweb builds company profile websites, online stores, and web apps for Indonesian businesses: from planning to launch, with SEO and maintenance included.',
        primary: 'Free consultation',
        secondary: 'See services',
      },
      services: {
        title: 'Our services',
        intro:
          'Pick what fits your stage of business. Every site we build is responsive, secure, and easy to manage yourself.',
        items: [
          [
            'Company profile website',
            'Present your profile, services, and portfolio professionally so prospects trust you quickly.',
          ],
          [
            'Online store',
            'Product catalog, cart, and bank transfer or cash-on-delivery payments, with no marketplace commission.',
          ],
          [
            'Campaign landing page',
            'One page, one goal: sign-ups, sales, or enquiries via WhatsApp.',
          ],
          [
            'Custom web applications',
            'Booking systems, internal dashboards, or customer portals that follow your workflow.',
          ],
          [
            'SEO & speed',
            'Page structure, metadata, and performance tuned to be found on Google and AI search engines.',
          ],
          [
            'Maintenance & security',
            'Regular updates, backups, SSL, and monitoring to keep your site online.',
          ],
        ],
      },
      process: {
        title: 'How we work',
        intro: 'Four clear stages, with a preview you can check at every step.',
        items: [
          [
            'Discovery',
            'We learn about your business, customers, and goals, then outline the pages you need.',
          ],
          ['Design', 'Layouts for phone and desktop, refined with your feedback.'],
          [
            'Development',
            'The site is built, filled with content, and tested for speed, security, and SEO.',
          ],
          [
            'Launch & support',
            'Your site goes live on your domain, and your team learns to manage it.',
          ],
        ],
      },
      stats: {
        title: 'Standard on every website',
        items: [
          ['< 2 s', 'target page load time'],
          ['100%', 'responsive on phone, tablet, desktop'],
          ['2 languages', 'Indonesian & English ready'],
          ['SSL', 'secure connection on every page'],
        ],
      },
      faq: {
        title: 'Frequently asked questions',
        items: [
          [
            'How long does a website take?',
            'A company profile site usually takes 2–4 weeks, depending on the number of pages and how ready your materials are. Online stores and web apps are scheduled after discovery.',
          ],
          [
            'Can I edit the content myself?',
            'Yes. You get an admin dashboard to change text, images, products, and articles without touching code.',
          ],
          [
            'Are domain and hosting included?',
            'We help register your domain and set up hosting. The details are in the quote before work starts.',
          ],
          [
            'What if something breaks after launch?',
            'During the maintenance period we monitor and fix technical issues. Reach us through the form or WhatsApp.',
          ],
        ],
      },
      cta: {
        heading: 'Ready for a website that works for your business?',
        text: 'Tell us what you need. We reply with a page plan and a cost estimate.',
        action: 'Start a consultation',
      },
      contact: {
        title: 'Free consultation',
        intro: 'Fill in the form below. Our team replies on the next business day.',
      },
      nav: [
        ['Services', '/#layanan'],
        ['Process', '/#proses'],
        ['FAQ', '/#faq'],
        ['Contact', '/#kontak'],
      ],
    },
  },
};

// ---- Multicover: cover ban serep & cover mobil (tema Torsi) -------------------------------

const MULTICOVER: IndustrySite = {
  id: '1d000000-0000-4000-8000-000000000002',
  slug: 'multicover',
  alias: 'multicover',
  name: 'Multicover',
  theme: 'torsi',
  description: {
    id: 'Produsen cover ban serep dan cover mobil: ukuran pas, bahan kuat, bisa cetak logo sendiri.',
    en: 'Spare tire covers and car covers: precise fit, tough materials, custom logo printing.',
  },
  home: {
    id: {
      title: 'Beranda',
      hero: {
        heading: 'Cover ban serep & cover mobil yang pas di setiap tipe',
        sub: 'Multicover membuat cover ban serep dan cover mobil dengan ukuran presisi, bahan kuat, dan desain sesuai keinginan Anda, untuk pemakaian pribadi, komunitas, maupun dealer.',
        primary: 'Pesan sekarang',
        secondary: 'Lihat produk',
      },
      services: {
        title: 'Produk & layanan',
        intro: 'Semua produk dibuat sesuai ukuran ban atau tipe mobil Anda.',
        items: [
          [
            'Cover ban serep',
            'Untuk mobil dengan ban serep di pintu belakang. Dibuat sesuai ukuran ban, rapat dan tidak mudah lepas.',
          ],
          [
            'Cover mobil',
            'Melindungi cat dari debu, panas, hujan, dan kotoran burung, untuk parkir di garasi maupun di luar.',
          ],
          [
            'Cetak logo & desain sendiri',
            'Tambahkan nama usaha, logo komunitas, atau gambar pilihan Anda di cover ban serep.',
          ],
          [
            'Pesanan partai',
            'Harga khusus untuk dealer, bengkel, komunitas, dan klub mobil yang memesan dalam jumlah banyak.',
          ],
          [
            'Ukuran presisi',
            'Cukup kirim ukuran ban atau tipe dan tahun mobil; kami cocokkan dengan pola yang sesuai.',
          ],
          [
            'Kirim ke seluruh Indonesia',
            'Pesanan dikemas rapi dan dikirim lewat ekspedisi pilihan, lengkap dengan nomor resi.',
          ],
        ],
      },
      process: {
        title: 'Cara memesan',
        items: [
          ['Pilih produk', 'Tentukan cover ban serep atau cover mobil, beserta warna dan bahan.'],
          [
            'Kirim ukuran & desain',
            'Kirim ukuran ban (mis. 265/65 R17) atau tipe mobil, serta logo bila ingin dicetak.',
          ],
          ['Produksi', 'Kami kirim contoh desain untuk Anda setujui, lalu cover dibuat.'],
          ['Pengiriman', 'Cover dikirim ke alamat Anda. Bayar lewat transfer bank atau COD.'],
        ],
      },
      stats: {
        title: 'Yang Anda dapat',
        items: [
          ['Custom', 'logo, nama, dan warna sesuai keinginan'],
          ['Presisi', 'ukuran mengikuti ban & tipe mobil'],
          ['Partai', 'harga khusus pesanan dalam jumlah banyak'],
          ['Nasional', 'pengiriman ke seluruh Indonesia'],
        ],
      },
      faq: {
        title: 'Pertanyaan yang sering diajukan',
        items: [
          [
            'Bagaimana cara mengetahui ukuran ban serep saya?',
            'Lihat tulisan di dinding ban, misalnya 265/65 R17. Kirimkan angka itu kepada kami, atau foto dinding ban bila ragu.',
          ],
          [
            'Apakah bisa mencetak logo sendiri?',
            'Bisa. Kirim file logo dengan resolusi tinggi. Kami kirim contoh tampilan sebelum produksi.',
          ],
          [
            'Berapa lama pesanan dibuat?',
            'Lama produksi tergantung jenis produk dan jumlah pesanan. Perkiraannya kami sampaikan saat Anda memesan.',
          ],
          [
            'Cara bayarnya bagaimana?',
            'Transfer bank atau bayar di tempat (COD) untuk daerah yang terjangkau. Konfirmasi pembayaran lewat WhatsApp.',
          ],
        ],
      },
      cta: {
        heading: 'Lindungi mobil Anda dengan cover yang pas',
        text: 'Kirim ukuran ban atau tipe mobil Anda. Kami balas dengan pilihan bahan dan harga.',
        action: 'Minta penawaran',
      },
      contact: {
        title: 'Pesan atau tanya harga',
        intro: 'Tulis ukuran ban atau tipe dan tahun mobil Anda, serta jumlah yang ingin dipesan.',
      },
      nav: [
        ['Produk', '/#layanan'],
        ['Cara pesan', '/#proses'],
        ['FAQ', '/#faq'],
        ['Kontak', '/#kontak'],
      ],
    },
    en: {
      title: 'Home',
      hero: {
        heading: 'Spare tire covers & car covers that fit every model',
        sub: 'Multicover makes spare tire covers and car covers with precise sizing, tough materials, and your own design, for private owners, car clubs, and dealers.',
        primary: 'Order now',
        secondary: 'See products',
      },
      services: {
        title: 'Products & services',
        intro: 'Every product is made to match your tire size or car model.',
        items: [
          [
            'Spare tire covers',
            'For cars with a rear-mounted spare. Made to your tire size, snug and secure.',
          ],
          [
            'Car covers',
            'Protects paint from dust, heat, rain, and bird droppings, in the garage or outdoors.',
          ],
          [
            'Custom logo & design',
            'Add your business name, club logo, or artwork to your spare tire cover.',
          ],
          ['Bulk orders', 'Special pricing for dealers, workshops, communities, and car clubs.'],
          [
            'Precise sizing',
            'Just send your tire size or car model and year; we match the right pattern.',
          ],
          [
            'Shipping across Indonesia',
            'Orders are packed carefully and shipped with the courier of your choice, with tracking.',
          ],
        ],
      },
      process: {
        title: 'How to order',
        items: [
          ['Choose a product', 'Pick a spare tire cover or car cover, plus colour and material.'],
          [
            'Send size & design',
            'Send your tire size (e.g. 265/65 R17) or car model, and your logo if you want it printed.',
          ],
          ['Production', 'We send a design proof for your approval, then make the cover.'],
          [
            'Delivery',
            'The cover ships to your address. Pay by bank transfer or cash on delivery.',
          ],
        ],
      },
      stats: {
        title: 'What you get',
        items: [
          ['Custom', 'logo, name, and colours of your choice'],
          ['Precise', 'sized to your tire & car model'],
          ['Bulk', 'special pricing for large orders'],
          ['Nationwide', 'shipping across Indonesia'],
        ],
      },
      faq: {
        title: 'Frequently asked questions',
        items: [
          [
            'How do I find my spare tire size?',
            'Check the text on the tire sidewall, for example 265/65 R17. Send us that number, or a photo of the sidewall if unsure.',
          ],
          [
            'Can you print my own logo?',
            'Yes. Send a high-resolution logo file. We send a proof before production.',
          ],
          [
            'How long does an order take?',
            'Production time depends on the product and quantity. We give you an estimate when you order.',
          ],
          [
            'How can I pay?',
            'Bank transfer, or cash on delivery where available. Confirm your payment via WhatsApp.',
          ],
        ],
      },
      cta: {
        heading: 'Protect your car with a cover that fits',
        text: 'Send your tire size or car model. We reply with material options and pricing.',
        action: 'Request a quote',
      },
      contact: {
        title: 'Order or ask for a price',
        intro: 'Tell us your tire size or car model and year, and how many you need.',
      },
      nav: [
        ['Products', '/#layanan'],
        ['How to order', '/#proses'],
        ['FAQ', '/#faq'],
        ['Contact', '/#kontak'],
      ],
    },
  },
};

const MULTITANGKI: IndustrySite = {
  id: '1d000000-0000-4000-8000-000000000003',
  slug: 'multitangki',
  alias: 'multitangki',
  name: 'Multitangki',
  theme: 'baja',
  description: {
    id: 'Fabrikasi tangki lapis baja dan stainless steel sesuai kapasitas, ukuran, dan kebutuhan industri Anda.',
    en: 'Fabrication of carbon steel and stainless steel tanks built to your capacity, size, and industry needs.',
  },
  home: {
    id: {
      title: 'Beranda',
      hero: {
        heading: 'Tangki lapis baja & stainless steel, dibuat sesuai kebutuhan Anda',
        sub: 'Multitangki merancang dan membuat tangki untuk air, BBM, minyak, dan bahan kimia, dari gambar teknik sampai tangki siap pakai di lokasi Anda.',
        primary: 'Minta penawaran',
        secondary: 'Lihat layanan',
      },
      services: {
        title: 'Layanan kami',
        intro: 'Setiap tangki dirancang mengikuti isi, kapasitas, dan tempat pemasangannya.',
        items: [
          [
            'Tangki stainless steel',
            'Untuk air bersih, makanan & minuman, dan bahan yang butuh kebersihan tinggi serta tahan karat.',
          ],
          [
            'Tangki lapis baja',
            'Tangki baja karbon untuk solar, BBM, oli, dan kebutuhan industri yang menuntut kekuatan.',
          ],
          [
            'Ukuran & kapasitas custom',
            'Tangki tegak atau rebah, di atas maupun di bawah tanah, dengan dimensi sesuai lahan Anda.',
          ],
          [
            'Kelengkapan tangki',
            'Manhole, tangga, katup, indikator level, dan saluran masuk-keluar sesuai kebutuhan pemakaian.',
          ],
          [
            'Gambar teknik',
            'Desain dan gambar kerja kami siapkan lebih dulu, untuk Anda periksa sebelum produksi dimulai.',
          ],
          [
            'Pengiriman & pemasangan',
            'Tangki dikirim ke lokasi proyek dan dapat dipasang oleh tim kami.',
          ],
        ],
      },
      process: {
        title: 'Alur pengerjaan',
        items: [
          ['Konsultasi', 'Ceritakan isi tangki, kapasitas, dan lokasi pemasangan.'],
          ['Gambar & penawaran', 'Kami kirim gambar teknik, spesifikasi bahan, dan harga.'],
          ['Fabrikasi', 'Tangki dibuat di bengkel kami setelah gambar dan harga Anda setujui.'],
          ['Kirim & pasang', 'Tangki dikirim dan dipasang di lokasi, lalu diserahterimakan.'],
        ],
      },
      stats: {
        title: 'Yang Anda dapat',
        items: [
          ['Custom', 'kapasitas & ukuran sesuai kebutuhan'],
          ['2 bahan', 'stainless steel atau baja karbon'],
          ['Gambar teknik', 'Anda setujui sebelum produksi'],
          ['Sampai lokasi', 'pengiriman & pemasangan'],
        ],
      },
      faq: {
        title: 'Pertanyaan yang sering diajukan',
        items: [
          [
            'Kapan memilih stainless steel, kapan baja karbon?',
            'Stainless steel cocok untuk air minum, makanan, dan bahan yang mudah membuat karat. Baja karbon cocok untuk BBM, oli, dan kebutuhan industri dengan biaya lebih hemat. Kami bantu memilih sesuai isi tangki.',
          ],
          [
            'Apakah bisa membuat tangki dengan ukuran khusus?',
            'Bisa. Kapasitas, bentuk (tegak atau rebah), dan kelengkapan dibuat mengikuti kebutuhan dan luas lahan Anda.',
          ],
          [
            'Berapa lama tangki selesai dibuat?',
            'Tergantung ukuran, bahan, dan jumlah tangki. Jadwal pengerjaan kami cantumkan di penawaran.',
          ],
          [
            'Data apa saja yang perlu saya siapkan?',
            'Isi tangki, kapasitas yang diinginkan, lokasi pemasangan, dan foto atau ukuran lahan bila ada.',
          ],
        ],
      },
      cta: {
        heading: 'Butuh tangki untuk proyek Anda?',
        text: 'Kirim kebutuhan Anda. Kami balas dengan gambar awal, pilihan bahan, dan penawaran harga.',
        action: 'Minta penawaran',
      },
      contact: {
        title: 'Konsultasi & penawaran',
        intro: 'Tulis isi tangki, kapasitas, jumlah, dan lokasi pemasangan.',
      },
      nav: [
        ['Layanan', '/#layanan'],
        ['Alur kerja', '/#proses'],
        ['FAQ', '/#faq'],
        ['Kontak', '/#kontak'],
      ],
    },
    en: {
      title: 'Home',
      hero: {
        heading: 'Carbon steel & stainless steel tanks, built to your needs',
        sub: 'Multitangki designs and fabricates tanks for water, fuel, oil, and chemicals, from engineering drawings to a tank ready to use on your site.',
        primary: 'Request a quote',
        secondary: 'See services',
      },
      services: {
        title: 'Our services',
        intro: 'Every tank is designed around its contents, capacity, and installation site.',
        items: [
          [
            'Stainless steel tanks',
            'For clean water, food & beverage, and materials that need high hygiene and corrosion resistance.',
          ],
          [
            'Carbon steel tanks',
            'Strong steel tanks for diesel, fuel, oil, and demanding industrial use.',
          ],
          [
            'Custom size & capacity',
            'Vertical or horizontal, above or below ground, sized to fit your site.',
          ],
          [
            'Tank fittings',
            'Manholes, ladders, valves, level indicators, and inlets/outlets to suit how you use the tank.',
          ],
          [
            'Engineering drawings',
            'We prepare the design and shop drawings first, for you to review before fabrication starts.',
          ],
          [
            'Delivery & installation',
            'Tanks are delivered to your project site and can be installed by our team.',
          ],
        ],
      },
      process: {
        title: 'How we work',
        items: [
          ['Consultation', 'Tell us the contents, capacity, and installation site.'],
          ['Drawing & quote', 'We send engineering drawings, material specs, and pricing.'],
          [
            'Fabrication',
            'The tank is built in our workshop once you approve the drawing and price.',
          ],
          ['Delivery & install', 'The tank is delivered, installed on site, and handed over.'],
        ],
      },
      stats: {
        title: 'What you get',
        items: [
          ['Custom', 'capacity & size to your needs'],
          ['2 materials', 'stainless steel or carbon steel'],
          ['Drawings', 'approved by you before fabrication'],
          ['On site', 'delivery & installation'],
        ],
      },
      faq: {
        title: 'Frequently asked questions',
        items: [
          [
            'When should I choose stainless steel over carbon steel?',
            'Stainless steel suits drinking water, food, and corrosive materials. Carbon steel suits fuel, oil, and industrial use at a lower cost. We help you choose based on what the tank will hold.',
          ],
          [
            'Can you build a tank to a custom size?',
            'Yes. Capacity, shape (vertical or horizontal), and fittings follow your needs and available space.',
          ],
          [
            'How long does fabrication take?',
            'It depends on size, material, and quantity. The schedule is stated in our quote.',
          ],
          [
            'What information should I prepare?',
            'What the tank will hold, the capacity you need, the installation site, and photos or dimensions of the area if available.',
          ],
        ],
      },
      cta: {
        heading: 'Need a tank for your project?',
        text: 'Send us your requirements. We reply with an initial drawing, material options, and a quote.',
        action: 'Request a quote',
      },
      contact: {
        title: 'Consultation & quotes',
        intro: 'Tell us the contents, capacity, quantity, and installation site.',
      },
      nav: [
        ['Services', '/#layanan'],
        ['How we work', '/#proses'],
        ['FAQ', '/#faq'],
        ['Contact', '/#kontak'],
      ],
    },
  },
};

export const INDUSTRY_SITES: readonly IndustrySite[] = [MULTIWEB, MULTICOVER, MULTITANGKI];

// ---- Generator ---------------------------------------------------------------------------

export type IndustryEnv = 'local' | 'staging';

export const industryHostname = (site: IndustrySite, env: IndustryEnv): string =>
  env === 'local' ? `${site.alias}.localhost` : `${site.alias}-allweb.nusagomail.workers.dev`;

function siteSql(site: IndustrySite, env: IndustryEnv): string {
  const settings = JSON.stringify({
    seo: { description: site.description, organization: { legalName: site.name } },
  });
  return [
    `-- Situs ${site.name} (tema ${site.theme}).`,
    'INSERT INTO sites (id, slug, name, theme_slug, default_locale, enabled_locales, status, modules, settings)',
    `VALUES (${q(site.id)}, ${q(site.slug)}, ${q(site.name)}, ${q(site.theme)}, 'id', '["id","en"]', 'active', '{}', ${q(settings)})`,
    'ON CONFLICT (id) DO UPDATE SET',
    '  slug = excluded.slug, name = excluded.name, theme_slug = excluded.theme_slug,',
    '  default_locale = excluded.default_locale, enabled_locales = excluded.enabled_locales,',
    '  status = excluded.status, settings = json_patch(sites.settings, excluded.settings);',
    'INSERT OR IGNORE INTO domains (id, site_id, hostname, is_primary)',
    `VALUES (${q(site.id.replace(/^1d/, '1e'))}, ${q(site.id)}, ${q(industryHostname(site, env))}, 1);`,
    '',
  ].join('\n');
}

function contentSql(site: IndustrySite): string {
  const s = { site_id: site.id };
  const pageId = `${site.slug}-page-home`;
  return [
    `DELETE FROM pages WHERE site_id = ${q(site.id)};`,
    `DELETE FROM navigation WHERE site_id = ${q(site.id)};`,
    insert('pages', [
      { id: pageId, ...s, slug: 'home', status: 'published', published_at: PUBLISHED_AT },
    ]),
    insert(
      'page_translations',
      LOCALES.map((locale) => ({
        page_id: pageId,
        ...s,
        locale,
        title: site.home[locale].title,
        blocks: JSON.stringify(homeBlocks(site.home[locale])),
      })),
    ),
    insert(
      'navigation',
      LOCALES.flatMap((locale) =>
        (['header', 'footer'] as const).map((location) => ({
          id: `${site.slug}-nav-${location}-${locale}`,
          ...s,
          locale,
          location,
          items: JSON.stringify(site.home[locale].nav.map(([label, href]) => ({ label, href }))),
        })),
      ),
    ),
  ].join('\n');
}

export function buildIndustrySeed(env: IndustryEnv): string {
  return [
    `-- Situs bisnis Multi… (ADR 0042), ${env === 'local' ? 'LOKAL (E2E)' : 'STAGING'}. Dihasilkan seed/industry.ts, JANGAN diedit manual.`,
    '-- PERINGATAN: menghapus & mengisi ulang SEMUA halaman dan menu situs-situs ini.',
    ...INDUSTRY_SITES.flatMap((site) => [siteSql(site, env), contentSql(site)]),
  ].join('\n');
}

export function industrySeeds(): Record<string, string> {
  return {
    'industry-local.sql': buildIndustrySeed('local'),
    'industry-staging.sql': buildIndustrySeed('staging'),
  };
}

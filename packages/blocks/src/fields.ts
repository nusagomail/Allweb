/**
 * Deskripsi formulir editor blok di admin (ADR 0015). Tidak mengganti schema Zod: validasi
 * tetap `parseBlock()` di server. File ini hanya memberi label berbahasa Indonesia dan jenis
 * isian per field. Tes memastikan setiap field schema punya pasangan di sini (dan sebaliknya).
 */
import type { BlockType } from './definitions';

export type FieldSpec =
  | { kind: 'text'; key: string; label: string; required?: boolean; max: number; hint?: string }
  | { kind: 'textarea'; key: string; label: string; required?: boolean; max: number }
  | {
      kind: 'number';
      key: string;
      label: string;
      min: number;
      max: number;
      /** Kelipatan; < 1 berarti boleh desimal (bawaan 1 = bilangan bulat). */
      step?: number;
      hint?: string;
    }
  | {
      kind: 'select';
      key: string;
      label: string;
      options: readonly { value: string | number; label: string }[];
    }
  | { kind: 'href'; key: string; label: string; required?: boolean }
  | { kind: 'image'; key: string; label: string; required?: boolean }
  | { kind: 'video'; key: string; label: string; required?: boolean }
  | { kind: 'checkbox'; key: string; label: string; hint?: string }
  | { kind: 'group'; key: string; label: string; required?: boolean; fields: readonly FieldSpec[] }
  | {
      kind: 'list';
      key: string;
      label: string;
      itemLabel: string;
      min: number;
      max: number;
      /** Item berupa objek dengan field ini. */
      fields: readonly FieldSpec[];
    }
  | {
      kind: 'imageList';
      key: string;
      label: string;
      min: number;
      max: number;
      /** Tiap gambar boleh diberi keterangan (`caption`). */
      captions?: boolean;
    }
  | { kind: 'richtext'; key: string; label: string };

export interface VariantSpec {
  value: string;
  label: string;
  fields: readonly FieldSpec[];
  /** Nilai awal isian khusus varian ini saat varian dipilih. */
  starter: Record<string, unknown>;
}

export interface BlockFormSpec {
  label: string;
  description: string;
  fields: readonly FieldSpec[];
  /**
   * Field tambahan bergantung pada satu isian pilihan (`embed`: `provider`, `tool`: `tool`).
   * Saat varian diganti, hanya isian di `keep` (dan `fields` bersama) yang dipertahankan.
   */
  variants?: {
    key: string;
    label: string;
    keep: readonly string[];
    options: readonly VariantSpec[];
  };
}

/** Nilai awal kalkulator cicilan (sama dengan bawaan schema). */
const LOAN_STARTER = {
  currency: 'IDR',
  method: 'annuity',
  annualRate: 10,
  rateEditable: false,
  minAmount: 1_000_000,
  maxAmount: 500_000_000,
  defaultAmount: 50_000_000,
  maxTenorMonths: 60,
  defaultTenorMonths: 12,
};

const title: FieldSpec = { kind: 'text', key: 'title', label: 'Judul bagian', max: 200 };
const actionFields: readonly FieldSpec[] = [
  { kind: 'text', key: 'label', label: 'Teks tombol', required: true, max: 80 },
  { kind: 'href', key: 'href', label: 'Tautan', required: true },
  {
    kind: 'select',
    key: 'style',
    label: 'Gaya',
    options: [
      { value: 'primary', label: 'Utama' },
      { value: 'secondary', label: 'Kedua' },
    ],
  },
];

const embedCommon: readonly FieldSpec[] = [
  { kind: 'text', key: 'title', label: 'Judul (untuk pembaca layar)', required: true, max: 200 },
  {
    kind: 'select',
    key: 'aspect',
    label: 'Rasio',
    options: [
      { value: '16:9', label: '16:9 (lebar)' },
      { value: '4:3', label: '4:3' },
      { value: '1:1', label: '1:1 (persegi)' },
    ],
  },
];

export const BLOCK_FORMS: Record<BlockType, BlockFormSpec> = {
  hero: {
    label: 'Hero (pembuka)',
    description: 'Judul besar di bagian atas halaman, dengan gambar dan tombol.',
    fields: [
      { kind: 'text', key: 'heading', label: 'Judul', required: true, max: 200 },
      { kind: 'textarea', key: 'subheading', label: 'Subjudul', max: 500 },
      { kind: 'image', key: 'image', label: 'Gambar' },
      {
        kind: 'list',
        key: 'actions',
        label: 'Tombol',
        itemLabel: 'Tombol',
        min: 0,
        max: 2,
        fields: actionFields,
      },
      {
        kind: 'select',
        key: 'align',
        label: 'Perataan',
        options: [
          { value: 'start', label: 'Kiri' },
          { value: 'center', label: 'Tengah' },
        ],
      },
    ],
  },
  rich_text: {
    label: 'Teks',
    description: 'Paragraf teks.',
    fields: [{ kind: 'richtext', key: 'doc', label: 'Isi' }],
  },
  image: {
    label: 'Gambar',
    description: 'Satu gambar dengan keterangan.',
    fields: [
      { kind: 'image', key: 'image', label: 'Gambar', required: true },
      { kind: 'text', key: 'caption', label: 'Keterangan', max: 300 },
      {
        kind: 'select',
        key: 'width',
        label: 'Lebar',
        options: [
          { value: 'content', label: 'Sebatas teks' },
          { value: 'wide', label: 'Lebar' },
          { value: 'full', label: 'Penuh' },
        ],
      },
    ],
  },
  gallery: {
    label: 'Galeri',
    description: 'Kumpulan gambar: kisi, susun, atau geser, dengan tampilan besar saat diklik.',
    fields: [
      title,
      { kind: 'imageList', key: 'images', label: 'Gambar', min: 1, max: 24, captions: true },
      {
        kind: 'select',
        key: 'layout',
        label: 'Tata letak',
        options: [
          { value: 'grid', label: 'Kisi (ukuran sama)' },
          { value: 'masonry', label: 'Susun (tinggi asli)' },
          { value: 'carousel', label: 'Geser ke samping' },
        ],
      },
      {
        kind: 'checkbox',
        key: 'lightbox',
        label: 'Perbesar saat gambar diklik',
      },
      {
        kind: 'select',
        key: 'columns',
        label: 'Kolom',
        options: [
          { value: 2, label: '2' },
          { value: 3, label: '3' },
          { value: 4, label: '4' },
        ],
      },
    ],
  },
  features: {
    label: 'Keunggulan',
    description: 'Daftar poin dengan judul dan penjelasan.',
    fields: [
      title,
      { kind: 'textarea', key: 'intro', label: 'Pengantar', max: 500 },
      {
        kind: 'list',
        key: 'items',
        label: 'Poin',
        itemLabel: 'Poin',
        min: 1,
        max: 12,
        fields: [
          { kind: 'text', key: 'title', label: 'Judul', required: true, max: 120 },
          { kind: 'textarea', key: 'text', label: 'Penjelasan', required: true, max: 500 },
        ],
      },
    ],
  },
  cta: {
    label: 'Ajakan (CTA)',
    description: 'Kotak ajakan dengan satu tombol.',
    fields: [
      { kind: 'text', key: 'heading', label: 'Judul', required: true, max: 200 },
      { kind: 'textarea', key: 'text', label: 'Teks', max: 500 },
      { kind: 'group', key: 'action', label: 'Tombol', required: true, fields: actionFields },
    ],
  },
  testimonials: {
    label: 'Testimoni',
    description: 'Kutipan dari pelanggan.',
    fields: [
      title,
      {
        kind: 'list',
        key: 'items',
        label: 'Testimoni',
        itemLabel: 'Testimoni',
        min: 1,
        max: 12,
        fields: [
          { kind: 'textarea', key: 'quote', label: 'Kutipan', required: true, max: 1000 },
          { kind: 'text', key: 'name', label: 'Nama', required: true, max: 100 },
          { kind: 'text', key: 'role', label: 'Peran/jabatan', max: 120 },
          { kind: 'image', key: 'photo', label: 'Foto' },
        ],
      },
    ],
  },
  faq: {
    label: 'Tanya jawab (FAQ)',
    description: 'Pertanyaan umum; juga dibaca mesin pencari.',
    fields: [
      title,
      {
        kind: 'list',
        key: 'items',
        label: 'Pertanyaan',
        itemLabel: 'Pertanyaan',
        min: 1,
        max: 30,
        fields: [
          { kind: 'text', key: 'question', label: 'Pertanyaan', required: true, max: 300 },
          { kind: 'textarea', key: 'answer', label: 'Jawaban', required: true, max: 3000 },
        ],
      },
    ],
  },
  contact_form: {
    label: 'Form kontak',
    description: 'Formulir pesan; pesan masuk ke admin.',
    fields: [title, { kind: 'textarea', key: 'intro', label: 'Pengantar', max: 500 }],
  },
  post_list: {
    label: 'Artikel terbaru',
    description: 'Daftar artikel blog terbaru (butuh modul blog).',
    fields: [
      title,
      { kind: 'number', key: 'limit', label: 'Jumlah artikel', min: 1, max: 12 },
      {
        kind: 'text',
        key: 'category',
        label: 'Slug kategori (opsional)',
        max: 120,
        hint: 'Kosongkan untuk semua kategori.',
      },
    ],
  },
  stats: {
    label: 'Angka',
    description: 'Angka-angka penting.',
    fields: [
      title,
      {
        kind: 'list',
        key: 'items',
        label: 'Angka',
        itemLabel: 'Angka',
        min: 1,
        max: 8,
        fields: [
          { kind: 'text', key: 'value', label: 'Nilai', required: true, max: 20 },
          { kind: 'text', key: 'label', label: 'Keterangan', required: true, max: 100 },
        ],
      },
    ],
  },
  logo_cloud: {
    label: 'Logo',
    description: 'Deretan logo mitra atau klien.',
    fields: [
      title,
      {
        kind: 'list',
        key: 'logos',
        label: 'Logo',
        itemLabel: 'Logo',
        min: 1,
        max: 24,
        fields: [
          { kind: 'image', key: 'image', label: 'Gambar logo', required: true },
          { kind: 'href', key: 'href', label: 'Tautan (opsional)' },
        ],
      },
    ],
  },
  embed: {
    label: 'Sematan (YouTube, Vimeo, peta)',
    description: 'YouTube, Vimeo, atau Google Maps.',
    fields: [],
    variants: {
      key: 'provider',
      label: 'Sumber',
      keep: ['title', 'aspect'],
      options: [
        {
          value: 'youtube',
          label: 'YouTube',
          starter: { videoId: '' },
          fields: [
            {
              kind: 'text',
              key: 'videoId',
              label: 'ID video YouTube',
              required: true,
              max: 11,
              hint: 'Contoh: dari youtube.com/watch?v=aqz-KE-bpKQ, ID-nya aqz-KE-bpKQ.',
            },
            ...embedCommon,
          ],
        },
        {
          value: 'vimeo',
          label: 'Vimeo',
          starter: { videoId: '' },
          fields: [
            {
              kind: 'text',
              key: 'videoId',
              label: 'ID video Vimeo (angka)',
              required: true,
              max: 12,
            },
            ...embedCommon,
          ],
        },
        {
          value: 'google_maps',
          label: 'Google Maps',
          starter: { query: '' },
          fields: [
            { kind: 'text', key: 'query', label: 'Alamat / nama tempat', required: true, max: 300 },
            ...embedCommon,
          ],
        },
      ],
    },
  },
  video: {
    label: 'Video',
    description: 'Video dari media library (MP4/WebM), diputar langsung di situs.',
    fields: [
      title,
      { kind: 'video', key: 'video', label: 'Video', required: true },
      { kind: 'image', key: 'poster', label: 'Gambar sampul' },
      { kind: 'textarea', key: 'caption', label: 'Keterangan', max: 500 },
      {
        kind: 'select',
        key: 'width',
        label: 'Lebar',
        options: [
          { value: 'content', label: 'Sebatas teks' },
          { value: 'wide', label: 'Lebar' },
        ],
      },
    ],
  },
  animated_section: {
    label: 'Bagian beranimasi',
    description:
      'Judul, teks, gambar, dan poin yang muncul halus saat digulir (mati otomatis bila pengunjung memilih "kurangi gerakan").',
    fields: [
      { kind: 'text', key: 'heading', label: 'Judul', required: true, max: 200 },
      { kind: 'textarea', key: 'text', label: 'Teks', max: 1500 },
      { kind: 'image', key: 'image', label: 'Gambar' },
      {
        kind: 'select',
        key: 'imagePosition',
        label: 'Letak gambar (layar lebar)',
        options: [
          { value: 'end', label: 'Kanan' },
          { value: 'start', label: 'Kiri' },
        ],
      },
      {
        kind: 'list',
        key: 'items',
        label: 'Poin (opsional)',
        itemLabel: 'Poin',
        min: 0,
        max: 6,
        fields: [
          { kind: 'text', key: 'title', label: 'Judul poin', required: true, max: 120 },
          { kind: 'textarea', key: 'text', label: 'Penjelasan', max: 500 },
        ],
      },
      {
        kind: 'select',
        key: 'effect',
        label: 'Efek',
        options: [
          { value: 'fade-up', label: 'Muncul dari bawah' },
          { value: 'fade', label: 'Memudar masuk' },
          { value: 'zoom', label: 'Membesar' },
          { value: 'slide', label: 'Bergeser dari samping' },
        ],
      },
    ],
  },
  tool: {
    label: 'Alat interaktif',
    description:
      'Kalkulator dan alat lain untuk pengunjung. Tampil di situs bila modul "Alat interaktif" dinyalakan di Pengaturan → Modul.',
    fields: [title, { kind: 'textarea', key: 'intro', label: 'Pengantar (opsional)', max: 500 }],
    variants: {
      key: 'tool',
      label: 'Jenis alat',
      keep: [],
      options: [
        {
          value: 'loan_calculator',
          label: 'Kalkulator cicilan',
          starter: { ...LOAN_STARTER },
          fields: [
            {
              kind: 'select',
              key: 'currency',
              label: 'Mata uang',
              options: [
                { value: 'IDR', label: 'Rupiah (IDR)' },
                { value: 'USD', label: 'Dolar AS (USD)' },
              ],
            },
            {
              kind: 'select',
              key: 'method',
              label: 'Cara hitung bunga',
              options: [
                { value: 'annuity', label: 'Anuitas (cicilan tetap, bunga dari sisa pinjaman)' },
                { value: 'flat', label: 'Flat (bunga dari pinjaman awal)' },
              ],
            },
            {
              kind: 'number',
              key: 'annualRate',
              label: 'Bunga per tahun (%)',
              min: 0,
              max: 100,
              step: 0.01,
              hint: 'Boleh desimal, mis. 9,5.',
            },
            {
              kind: 'checkbox',
              key: 'rateEditable',
              label: 'Pengunjung boleh mengubah bunga',
            },
            { kind: 'number', key: 'minAmount', label: 'Pinjaman minimum', min: 1, max: 1e12 },
            { kind: 'number', key: 'maxAmount', label: 'Pinjaman maksimum', min: 1, max: 1e12 },
            {
              kind: 'number',
              key: 'defaultAmount',
              label: 'Pinjaman awal yang ditampilkan',
              min: 1,
              max: 1e12,
            },
            {
              kind: 'number',
              key: 'maxTenorMonths',
              label: 'Jangka waktu maksimum (bulan)',
              min: 1,
              max: 360,
            },
            {
              kind: 'number',
              key: 'defaultTenorMonths',
              label: 'Jangka waktu awal (bulan)',
              min: 1,
              max: 360,
            },
            {
              kind: 'textarea',
              key: 'note',
              label: 'Catatan di bawah hasil (opsional)',
              max: 500,
            },
          ],
        },
      ],
    },
  },
};

/** Data awal blok baru (belum tentu valid: isian wajib masih kosong). */
export const BLOCK_STARTERS: Record<BlockType, Record<string, unknown>> = {
  hero: { heading: '', actions: [], align: 'start' },
  rich_text: { doc: { type: 'doc', content: [] } },
  image: { width: 'content' },
  gallery: { images: [], columns: 3, layout: 'grid', lightbox: true },
  features: { items: [{ title: '', text: '' }] },
  cta: { heading: '', action: { label: '', href: '', style: 'primary' } },
  testimonials: { items: [{ quote: '', name: '' }] },
  faq: { items: [{ question: '', answer: '' }] },
  contact_form: {},
  post_list: { limit: 6 },
  stats: { items: [{ value: '', label: '' }] },
  logo_cloud: { logos: [] },
  embed: { provider: 'youtube', videoId: '', title: '', aspect: '16:9' },
  video: { width: 'content' },
  animated_section: { heading: '', items: [], imagePosition: 'end', effect: 'fade-up' },
  tool: { tool: 'loan_calculator', ...LOAN_STARTER },
};

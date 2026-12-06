/**
 * Data siap tampil yang dikirim aplikasi ke template tema. Tema hanya menampilkan;
 * URL, teks terjemahan konten, dan gambar sudah diselesaikan sebelumnya.
 */
import type { Block, ResolvedImage } from '@allweb/blocks';

export interface PostCardView {
  title: string;
  href: string;
  excerpt: string | null;
  publishedAt: Date;
  cover?: ResolvedImage | undefined;
}

export interface PaginationView {
  page: number;
  totalPages: number;
  prevHref?: string | undefined;
  nextHref?: string | undefined;
}

export interface BlogListView {
  heading: string;
  posts: PostCardView[];
  pagination: PaginationView;
}

export interface TermLinkView {
  name: string;
  href: string;
}

export interface PostView {
  title: string;
  excerpt: string | null;
  publishedAt: Date;
  cover?: ResolvedImage | undefined;
  /** HTML aman dari `richTextToHtml()`. */
  html: string;
  /** Diisi bila artikel diubah ≥ 1 hari setelah terbit (sinyal kesegaran untuk pembaca & AI). */
  updatedAt?: Date | undefined;
  author?:
    | {
        name: string;
        bio: string | null;
        avatar?: ResolvedImage | undefined;
        links: { label: string; url: string }[];
      }
    | undefined;
  categories: TermLinkView[];
  tags: TermLinkView[];
  /** Blok `faq` (sudah tervalidasi) bila artikel punya FAQ. */
  faq: Block[];
  blogHref: string;
}

// ---- Toko (ADR 0034) ---------------------------------------------------------

/** Harga yang sudah diformat untuk ditampilkan (mis. "Rp 150.000"). */
export interface PriceView {
  /** "Rp 120.000" atau "Rp 120.000 – Rp 150.000". */
  label: string;
  /** Harga coret (sebelum diskon), sudah diformat; hanya bila ada. */
  compareAt?: string | undefined;
}

export interface ProductCardView {
  name: string;
  href: string;
  summary: string | null;
  price: PriceView;
  available: boolean;
  image?: ResolvedImage | undefined;
}

export interface ProductListView {
  heading: string;
  products: ProductCardView[];
  pagination: PaginationView;
}

export interface VariantOptionView {
  /** Nama pilihan; null = produk tanpa pilihan. */
  name: string | null;
  sku: string | null;
  price: PriceView;
  available: boolean;
  /** "Sisa 3" bila stok dilacak & tinggal sedikit (≤ 5); selain itu tidak diisi. */
  lowStock?: number | undefined;
}

export interface ProductView {
  name: string;
  summary: string | null;
  price: PriceView;
  available: boolean;
  images: ResolvedImage[];
  /** HTML aman dari `richTextToHtml()`. */
  html: string;
  variants: VariantOptionView[];
  shopHref: string;
  /** Form "tambah ke keranjang"; tidak ada = checkout belum aktif (katalog saja). */
  buy?: BuyFormView | undefined;
}

// ---- Keranjang, checkout, status pesanan (ADR 0036) ---------------------------------

export interface BuyFormView {
  /** URL endpoint keranjang (POST). */
  action: string;
  locale: string;
  cartHref: string;
  options: { id: string; label: string; available: boolean }[];
}

export interface CartLineView {
  variantId: string;
  name: string;
  variantName: string | null;
  href: string;
  image?: ResolvedImage | undefined;
  unitPrice: string;
  quantity: number;
  /** Batas jumlah (stok atau batas keranjang). */
  max: number;
  lineTotal: string;
}

export type ShopNotice = 'changed' | 'empty' | 'invalid' | 'limited' | 'error' | 'unavailable';

export interface CartView {
  lines: CartLineView[];
  subtotal: string;
  /** Ada baris yang dihapus/dikurangi karena stok atau produk tidak tersedia lagi. */
  adjusted: boolean;
  notice?: ShopNotice | undefined;
  action: string;
  locale: string;
  checkoutHref: string;
  shopHref: string;
}

/** Metode bayar yang bisa dipilih pembeli (ADR 0039). */
export type PaymentMethodId = 'bank_transfer' | 'cod' | 'fake';

export interface CheckoutView {
  lines: CartLineView[];
  /** Urut tampil; yang pertama terpilih bawaan. */
  methods: PaymentMethodId[];
  subtotal: string;
  /** Total (angka) yang dilihat pembeli; dikirim balik untuk dicek server. */
  expectedTotal: number;
  notice?: ShopNotice | undefined;
  action: string;
  locale: string;
  cartHref: string;
}

export type OrderStatus = 'pending_payment' | 'paid' | 'cancelled' | 'expired';

export interface OrderStatusView {
  number: string;
  status: OrderStatus;
  createdAt: Date;
  /** Batas bayar; hanya untuk pesanan yang menunggu pembayaran. */
  expiresAt?: Date | undefined;
  items: { name: string; variantName: string | null; quantity: number; lineTotal: string }[];
  total: string;
  customer: { name: string; email: string; phone: string; address: string; note: string | null };
  /** Link halaman bayar gateway (hanya saat menunggu pembayaran). */
  payHref?: string | undefined;
  /** Metode bayar pesanan ini. */
  method: PaymentMethodId | 'other';
  /** Instruksi transfer bank/COD (hanya saat menunggu pembayaran, ADR 0039). */
  manual?:
    | {
        accounts: { bank: string; number: string; holder: string }[];
        /** Tautan WhatsApp berisi pesan konfirmasi; tidak ada bila nomor belum diatur. */
        whatsappHref?: string | undefined;
      }
    | undefined;
  shopHref: string;
}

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
}

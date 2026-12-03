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

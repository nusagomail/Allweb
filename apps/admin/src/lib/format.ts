import type { SiteStatus } from '@allweb/db';

const dateTime = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Jakarta',
});

/** Selisih WIB dari UTC (tetap, tanpa musim panas); dipakai untuk isian jadwal. */
export const WIB_OFFSET_MINUTES = 7 * 60;

/** Waktu dalam WIB (pemilik di Indonesia). */
export const formatDateTime = (date: Date): string => `${dateTime.format(date)} WIB`;

export const SITE_STATUS_LABELS: Record<SiteStatus, string> = {
  draft: 'Draf',
  active: 'Aktif',
  disabled: 'Nonaktif',
};

/** Label aksi audit yang mudah dibaca; aksi tak dikenal ditampilkan apa adanya. */
const ACTION_LABELS: Record<string, string> = {
  'site.create': 'Membuat situs',
  'site.update': 'Mengubah pengaturan situs',
  'media.upload': 'Mengunggah media',
  'media.update': 'Mengubah media',
  'media.delete': 'Menghapus media',
  'page.create': 'Membuat halaman',
  'page.update': 'Mengubah halaman',
  'page.publish': 'Menerbitkan halaman',
  'page.delete': 'Menghapus halaman',
  'page.discard_draft': 'Membuang draf halaman',
  'page.change_slug': 'Mengubah alamat halaman',
  'post.create': 'Membuat artikel',
  'post.update': 'Mengubah artikel',
  'post.publish': 'Menerbitkan artikel',
  'post.delete': 'Menghapus artikel',
  'post.discard_draft': 'Membuang draf artikel',
  'post.unschedule': 'Membatalkan jadwal artikel',
  'post.settings': 'Mengubah pengaturan artikel',
  'product.create': 'Membuat produk',
  'product.update': 'Mengubah isi produk',
  'product.translation_delete': 'Menghapus terjemahan produk',
  'product.variant_add': 'Menambah pilihan produk',
  'product.variant_update': 'Mengubah pilihan produk (harga/stok)',
  'product.variant_delete': 'Menghapus pilihan produk',
  'product.images': 'Mengubah foto produk',
  'product.publish': 'Menerbitkan produk',
  'product.unpublish': 'Menyembunyikan produk',
  'product.settings': 'Mengubah pengaturan produk',
  'order.cancel': 'Membatalkan pesanan',
  'order.mark_paid': 'Menandai pesanan lunas',
  'shop.payment_settings': 'Mengubah pengaturan pembayaran toko',
  'product.delete': 'Menghapus produk',
  'category.create': 'Membuat kategori',
  'category.update': 'Mengubah kategori',
  'category.delete': 'Menghapus kategori',
  'tag.create': 'Membuat tag',
  'tag.update': 'Mengubah tag',
  'tag.delete': 'Menghapus tag',
  'message.archive': 'Mengarsipkan pesan',
  'message.unarchive': 'Mengembalikan pesan dari arsip',
  'message.unread': 'Menandai pesan belum dibaca',
  'message.delete': 'Menghapus pesan',
  'chat.close': 'Menutup percakapan chat',
  'chat.reopen': 'Membuka kembali percakapan chat',
  'chat.delete': 'Menghapus percakapan chat',
  'navigation.update': 'Mengubah menu navigasi',
  'redirect.create': 'Menambah redirect',
  'redirect.delete': 'Menghapus redirect',
  'domain.add': 'Menambah domain',
  'domain.primary': 'Mengganti domain utama',
  'domain.remove': 'Menghapus domain',
};

export const actionLabel = (action: string): string => ACTION_LABELS[action] ?? action;

/** Ukuran file yang mudah dibaca (KB/MB). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${String(Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

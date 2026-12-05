# 0024. Blok media: galeri lanjutan & video di R2 (Stream ditunda)

- Status: diterima (2026-12-05)
- Terkait: ADR 0007 (format blok), 0008 (media R2), 0012 (CSP), 0022 (Popover API), 0023 (media library)

## Konteks

WORKPLAN Fase 2 tugas 2: galeri lanjutan dan video (R2 / Stream). BLUEPRINT §13: "video kecil"
di media library, "video besar via Stream". Cloudflare Stream berbayar dan butuh pengaturan
akun, jadi termasuk hal yang harus disetujui pemilik (CLAUDE.md).

## Keputusan

1. **Video kecil di R2** (gratis, bucket media yang sudah ada): MP4 (H.264) atau WebM, maks
   90 MB (di bawah batas body request Workers 100 MB). Unggah dengan body mentah ke
   `POST /api/sites/<slug>/media/video`; jenis diperiksa dari byte awal (`sniffVideo`)
   **sebelum** menulis ke R2, lalu isi dialirkan langsung ke R2 (`FixedLengthStream`), tidak
   ditahan di memori. QuickTime/MKV ditolak (tidak diputar semua browser).
2. **Penyajian dengan `Range`** (`serveMediaObject`): 206/416, `accept-ranges`, dipakai route
   publik `/media/...` dan pratinjau admin, supaya video bisa digeser.
3. **Blok `video`** (v1): `video` (referensi media), `poster` (gambar, opsional), `title`,
   `caption`, `width`. `<video controls playsinline>` bawaan browser tanpa JS; dengan sampul
   `preload="none"` (video baru diunduh saat diputar). Tidak ada autoplay. JSON-LD
   `VideoObject` bila ada sampul (Google mewajibkan `thumbnailUrl`).
4. **Galeri** (tetap v1, perubahan kompatibel): `layout` kisi / susun / geser (scroll-snap,
   wadah bisa difokus keyboard), keterangan per gambar, `lightbox` (bawaan aktif) memakai
   **Popover API**: tanpa JavaScript, Esc / klik di luar / tombol × menutup; gambar besar baru
   dimuat saat dibuka. Tanpa tombol sebelumnya/berikutnya (perlu JS untuk menutup popover
   lama).
5. Server menolak jenis media yang salah: isian video hanya video, isian gambar (termasuk
   sampul artikel) hanya gambar.
6. **Cloudflare Stream ditunda** sampai pemilik membutuhkan video besar dan menyetujui
   biayanya. Sementara itu video besar bisa lewat blok "Sematan" (YouTube/Vimeo).

## Konsekuensi

- Video tanpa biaya tambahan selain penyimpanan R2; kuota lalu lintas R2 ke internet gratis.
- Pengunjung memutar file asli (tanpa adaptive bitrate); cocok untuk klip pendek.
- Bila Stream disetujui: tambah varian sumber `stream` pada blok `video` (perubahan kompatibel),
  izin `frame-src`/`media-src` untuk domain Stream, dan ADR baru.

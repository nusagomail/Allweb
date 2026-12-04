# 0013 — Edge cache HTML & invalidasi lewat `content_version`

- Status: diterima
- Tanggal: 2026-12-04
- Terkait: BLUEPRINT §5 langkah 4–5 & §9, ADR 0002 (dark mode), ADR 0003/0012 (CSP hash)

## Konteks

BLUEPRINT §5 meminta HTML di-cache di edge dengan key `hostname + path + locale +
content_version`, dan setiap publish menaikkan `content_version` sehingga cache lama
otomatis tidak terpakai. Render tidak bergantung pada cookie/header (ADR 0002), dan CSP
memakai hash, bukan nonce (ADR 0003), jadi HTML yang sama aman dikirim ke semua pengunjung.

## Keputusan

1. **Cache API (`caches.default`)** di middleware `apps/web`, setelah tenant, redirect, dan
   locale diselesaikan. Logika murni ada di `@allweb/core` (`decideHtmlCache`, `edgeTtl`,
   `isStorable`); pemasangannya di `apps/web/src/lib/edge-cache.ts`.
2. **Key** = origin (hostname) + path (sudah memuat locale) + `__cv=<content_version>` +
   `__b=<build id>`. Build id dibuat saat build supaya deploy baru tidak menyajikan HTML
   yang merujuk aset lama.
3. **Yang di-cache:** hanya GET tanpa header `Authorization`, status 200, tanpa
   `Set-Cookie`, tanpa `no-store`/`private`. Parameter pelacak (`utm_*`, `fbclid`, `gclid`,
   dll.) dibuang dari key; parameter lain (mis. `?contact=sent`) **melewati** cache.
   `/api/`, `/og/`, `/media/`, `/_*` selalu dilewati (punya aturan cache sendiri).
4. **TTL edge** maksimum 1 hari, tetapi dipotong sampai jadwal terbit berikutnya
   (halaman/artikel terjadwal) supaya konten terjadwal muncul tepat waktu (minimal 30 detik).
5. **Browser** menerima `public, max-age=0, must-revalidate`, jadi pengunjung selalu
   bertanya ke edge dan perubahan langsung terlihat setelah `content_version` naik.
6. Salinan disimpan **sebelum** security headers ditambahkan; header keamanan dipasang
   ulang di setiap respons (HIT juga), jadi CSP tidak dobel. Header `x-cache`
   (`HIT`/`MISS`/`BYPASS`) untuk pemantauan.

## Konsekuensi

- Cache API **tidak menyimpan apa pun di `*.workers.dev`**. Staging (workers.dev) selalu
  `MISS`; cache baru benar-benar bekerja setelah situs memakai domain sendiri (Custom Domain).
  Pengujian dilakukan di preview lokal (Miniflare menjalankan Cache API sungguhan).
- Cache bersifat per data center; entri lama dengan `content_version` lama kedaluwarsa
  sendiri (TTL), tidak perlu purge. Purge lewat Cloudflare API tetap opsional untuk nanti.
- Admin (tugas berikutnya) cukup menaikkan `content_version` saat publish.

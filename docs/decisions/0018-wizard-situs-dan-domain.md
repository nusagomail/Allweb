# 0018 — Wizard situs baru dan checklist domain

- Status: diterima
- Tanggal: 2026-12-04
- Terkait: BLUEPRINT §5, §6 & §12, WORKPLAN Fase 1 tugas 16, ADR 0005 (deploy), ADR 0014
  (fondasi admin), ADR 0017 (pengaturan situs)

## Konteks

Situs baru harus bisa ditambah dari dashboard tanpa repo baru (BLUEPRINT §1): wizard (nama,
slug, tema, bahasa, domain) plus checklist langkah domain di Cloudflare (§12). Setiap domain
dilayani Worker `web` lewat **Custom Domain**, dan DNS domain harus ada di akun Cloudflare
yang sama (§5). Membuat Custom Domain butuh akses akun Cloudflare, jadi tetap dilakukan
pemilik (CLAUDE.md: DNS/domain = tanya pemilik).

## Keputusan

1. **Wizard `/sites/new`**: satu form bertahap tanpa JavaScript (nama & alamat admin, tema,
   bahasa, fitur, domain opsional). Alamat admin kosong → dibuat dari nama (`slugFromName`);
   `new` dicadangkan. Semua isian dicek dulu (`createSiteFromWizard` di `@allweb/core`);
   baru setelah lolos, situs dibuat **berstatus draf** + domain + halaman **beranda kosong
   (draf)**. D1 tanpa transaksi lintas langkah, jadi urutan "cek semua, lalu tulis" dipakai
   untuk menghindari situs setengah jadi karena input salah.
2. **Domain per situs** (`@allweb/core/domains.ts`, lewat `forSite`): tambah, jadikan utama,
   hapus. Isian dinormalkan (skema, path, port, huruf besar dibuang). `www.` ditolak karena
   situs publik sudah mengarahkan `www` → domain tanpa `www`. Domain pertama otomatis utama;
   menghapus domain utama mempromosikan domain lain. Domain milik situs lain ditolak dengan
   nama situsnya. Setiap perubahan menghapus cache tenant semua hostname terkait dan menaikkan
   `content_version` (URL kanonik ikut berubah).
3. **Cek koneksi**: admin meminta `https://<domain>/.well-known/allweb-site` (timeout 5 dtk).
   Situs publik menjawab id situs pemilik hostname (`no-store`), juga untuk situs draf, supaya
   domain bisa dicek sebelum situs diaktifkan. Hasil: tersambung / belum tersambung ke situs
   ini / belum bisa dihubungi. Id situs bukan rahasia (UUID acak tanpa data lain).
4. **Checklist Cloudflare** di halaman Domain (bahasa sederhana): domain aktif di akun yang
   sama → Worker (`allweb` di production, `allweb-staging` selain itu) → Settings → Domains &
   Routes → Add → Custom Domain → ulangi untuk `www.` → cek koneksi → terbitkan beranda &
   aktifkan situs. Ringkasan situs menampilkan checklist persiapan (domain, beranda terbit,
   situs aktif) sampai semuanya selesai.
5. Audit: `site.create` (tingkat platform), `domain.add|primary|remove`.

## Konsekuensi

- Admin tidak memanggil API Cloudflare dan tidak butuh token baru. Bila nanti ingin
  otomatis (membuat Custom Domain dari admin), perlu token API berizin Workers dan persetujuan
  pemilik.
- Situs dan domain di production tetap hanya dibuat di admin production oleh pemilik.
- Situs tidak bisa dihapus dari admin (sengaja; cukup dinonaktifkan di Pengaturan).

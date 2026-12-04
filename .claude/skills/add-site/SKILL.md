---
name: add-site
description: Langkah baku menambah website baru ke platform Allweb (satu Worker untuk semua domain) — situs + domain lewat admin, pilih tema, Custom Domain Cloudflare, cek SEO dasar. Pakai skill ini setiap kali pemilik ingin "menambah situs/website/bisnis baru", memasang domain ke situs, memindah situs ke domain lain, atau menyiapkan situs demo/staging baru, walaupun kata "add-site" tidak disebut.
---

# Menambah situs baru

Platform ini melayani **semua** situs dari Worker `allweb` (production) / `allweb-staging`
berdasarkan hostname (tabel `domains`). Situs baru **tidak** butuh repo, Worker, atau deploy baru.
Acuan: BLUEPRINT §1, §5, §12; ADR 0018 (wizard & domain), ADR 0020 (demo staging).

## Yang dikerjakan Claude vs pemilik

Domain, DNS, Custom Domain, dan akun Cloudflare = **pemilik** (CLAUDE.md "Berhenti & tanya").
Claude menyiapkan data dan memberi langkah bernomor dalam bahasa Indonesia sederhana.

## Langkah

1. **Kumpulkan isian** dari pemilik: nama bisnis, alamat admin (slug, opsional), tema
   (`THEME_CATALOG` di `packages/core/src/site-settings.ts`), bahasa utama + tambahan
   (`id`/`en`), fitur (mis. blog), domain (tanpa `www.`).
2. **Buat situs lewat admin**, bukan SQL: menu **+ Situs baru** (`/sites/new`). Wizard memvalidasi
   semuanya dulu lalu membuat situs **draf**, domain, dan beranda kosong (`createSiteFromWizard`).
   - Data demo yang harus bisa dibuat ulang (lokal/staging) boleh lewat seed:
     `packages/db/seed/local.sql` / `staging.sql` (UPSERT) + generator `seed/content.ts`
     (`UPDATE_SEED=1 pnpm --filter @allweb/db test`). Konten demo baru = file seed terpisah,
     karena file konten diawali penghapusan semua konten situs itu.
3. **Domain** (halaman **Domain** situs di admin). Beri pemilik langkah ini (sesuaikan nama):
   1. Domain harus ada di akun Cloudflare yang sama (Websites → Add a domain, ganti nameserver).
   2. Workers & Pages → `allweb` (production) atau `allweb-staging` → Settings → Domains & Routes
      → **Add → Custom Domain** → isi domain. Ulangi untuk `www.` (situs otomatis mengarahkan
      `www` ke domain utama).
   3. Kembali ke admin → **Cek koneksi**. Hasil "Terhubung" = `/.well-known/allweb-site`
      menjawab dengan id situs ini.
4. **Isi konten** di admin (halaman, menu, pengaturan SEO & kontak), lalu ubah status situs dari
   draf ke **aktif** di Pengaturan.
5. **Cek SEO dasar** dengan skill `seo-geo-check` (canonical memakai domain utama, sitemap,
   robots, `llms.txt`). Ingat: hanya production + situs aktif yang boleh diindeks.
6. Bila tema baru dibutuhkan → skill `create-theme`. Bila ke production → skill `release`.

## Hal yang sering terlewat

- Cache hostname di KV (`tenant:host:<hostname>`) bertahan sampai 5 menit setelah perubahan
  `domains` lewat SQL. Admin sudah menghapusnya otomatis; lewat SQL, hapus key-nya sendiri.
- Form kontak production butuh Turnstile + email (docs/deploy.md "Form kontak"): tanya pemilik.
- Perbarui `docs/PROGRESS.md` (dan `docs/deploy.md` bila menyentuh staging/production).

# Blueprint: Platform Multi-Website (1 Repo, 1 Dashboard)

> Dokumen ini adalah rencana induk untuk dibaca dan dieksekusi oleh Claude Code.
> Kerjakan **per fase** (lihat bagian 14). Jangan lompat fase. Selesaikan kriteria
> penerimaan satu fase sebelum lanjut ke fase berikutnya.
> Sebelum memakai API Cloudflare/Astro, **cek dokumentasi terbaru**. Detail versi
> dan batasan layanan bisa berubah.

---

## 1. Tujuan

Membangun satu sistem untuk menjalankan **banyak website bisnis milik satu orang**:

- **1 repo (monorepo)** untuk semua website.
- **Semua website publik dilayani oleh 1 Worker** di Cloudflare, dibedakan berdasarkan domain.
- **1 dashboard admin** untuk mengelola semua website (hanya pemilik yang login).
- Setiap website punya **domain sendiri** dan **desain sendiri** (unik per bisnis).
- Website baru cukup ditambah lewat dashboard + konfigurasi domain + tema, **tanpa repo baru**.

### Fitur standar setiap website
Company profile, blog, halaman kontak (form).

### Kebutuhan non-fungsional (wajib)
- Keamanan kuat.
- SEO lanjutan + GEO (optimasi untuk AI search).
- Performa tinggi (Core Web Vitals hijau).
- Responsif di semua ukuran layar.
- Multi-bahasa (minimal **Indonesia** & **Inggris**).
- Mode **dark/light**.
- Animasi & transisi halus.
- Bisa dikembangkan jangka panjang (modular).

### Fitur lanjutan (fase berikutnya)
Media library lengkap, alat interaktif (kalkulator, dll.), fitur AI, live chat, toko online.

---

## 2. Prinsip Arsitektur

1. **Multi-tenant by hostname**: request masuk → hostname dicocokkan ke `site` → konten & tema situs itu dirender.
2. **Pisahkan "mesin" dari "tampilan"**: logika (routing, SEO, data, keamanan) ada di `packages/`, desain ada di `themes/`.
3. **Halaman = daftar blok**: konten halaman disimpan sebagai blok terstruktur (JSON). Setiap tema menyediakan komponen render untuk setiap tipe blok.
4. **Modul bisa dinyalakan per situs** (feature flags): blog, tools, shop, chat, ai-chat, dll.
5. **Semua data ditandai `site_id`**: tidak boleh ada query konten tanpa filter `site_id`.
6. **Zero-JS by default**: JS hanya untuk komponen interaktif (Astro islands).
7. **i18n & dark mode adalah fondasi**, bukan tambahan belakangan.
8. **TypeScript strict** di seluruh repo.

---

## 3. Stack

| Area | Pilihan |
|---|---|
| Framework | **Astro** (mode SSR, `output: 'server'`) + adapter `@astrojs/cloudflare` |
| Runtime | **Cloudflare Workers** |
| Database | **Cloudflare D1** + **Drizzle ORM** (skema & migrasi) |
| Media | **Cloudflare R2** + Cloudflare image transformations |
| Video (opsional) | **Cloudflare Stream** |
| Cache/config | **Workers KV** (+ Cache API) |
| Styling | **Tailwind CSS** (mobile-first) + CSS variables (design tokens) |
| Komponen interaktif | **React** atau **Svelte** islands (pilih satu, konsisten) |
| Editor rich text (admin) | **Tiptap** (simpan sebagai JSON) |
| Validasi | **Zod** |
| Auth admin | **Cloudflare Access (Zero Trust)** + verifikasi JWT Access di middleware |
| Anti-spam | **Cloudflare Turnstile** |
| Email notifikasi | Cloudflare Email Service atau Resend |
| Background jobs | **Cloudflare Queues** |
| AI (fase 3) | **Workers AI** + **AI Gateway** + **Vectorize** |
| Realtime chat (fase 4) | **Durable Objects** (WebSocket) |
| Pembayaran (fase 4) | Payment gateway lokal (mis. Midtrans/Xendit), hosted checkout |
| Monorepo | **pnpm workspaces** (+ Turborepo opsional) |
| Testing | **Vitest** (unit), **Playwright** (E2E + visual multi-viewport), **Lighthouse CI** |
| CI/CD | GitHub + Workers Builds (preview per branch) / GitHub Actions + Wrangler |

---

## 4. Struktur Monorepo

```
/
├─ apps/
│  ├─ web/            # Worker publik: melayani SEMUA domain website
│  ├─ admin/          # Worker dashboard admin (admin.<domain-utama>)
│  └─ jobs/           # (Fase 3/4) Worker queue consumer, webhook pembayaran, DO chat
├─ packages/
│  ├─ core/           # tenant resolver, i18n, SEO, cache, security headers, utils
│  ├─ db/             # skema Drizzle, migrasi, query helpers (selalu scoped site_id)
│  ├─ blocks/         # definisi tipe blok + schema Zod (kontrak data)
│  ├─ ui/             # komponen dasar bersama (aksesibel, responsif)
│  └─ modules/
│     ├─ blog/
│     ├─ contact/
│     ├─ media/
│     ├─ tools/       # kalkulator, dll.
│     ├─ ai/          # (Fase 3)
│     ├─ chat/        # (Fase 4)
│     └─ shop/        # (Fase 4)
├─ themes/
│  ├─ _base/          # tema contoh/acuan
│  └─ <slug-tema>/    # satu folder per desain
│     ├─ theme.config.ts   # token warna (light/dark), font, metadata tema
│     ├─ layouts/
│     └─ blocks/      # komponen render per tipe blok
├─ BLUEPRINT.md
└─ CLAUDE.md          # ringkasan konvensi untuk Claude Code
```

**Kontrak tema**: setiap tema wajib mengekspor `theme.config.ts` dan komponen untuk semua blok inti. Kalau blok tidak diimplementasikan, fallback ke `_base`.

**Registry tema**: `themes` didaftarkan lewat registry statis (`slug → modul`). Pantau ukuran bundle Worker. Tema tidak boleh membawa library berat secara global.

---

## 5. Alur Request (Worker `apps/web`)

1. Request masuk, ambil `hostname` (normalisasi: lowercase, tanpa `www.` → redirect 301 ke versi kanonik).
2. **Tenant resolver**: cari `site` berdasarkan hostname → cache di KV / memori isolate. Kalau tidak ditemukan → 404 generik.
3. Tentukan **locale** dari path (`/` = default situs, `/en/...` = Inggris).
4. Cek **edge cache**. Cache key = `hostname + path + locale + content_version`.
5. Cache miss → ambil konten dari D1 → render dengan tema situs → simpan ke cache.
6. Tambahkan security headers.

**Invalidasi cache**: setiap publish dari admin menaikkan `content_version` situs di KV, jadi cache lama otomatis tidak terpakai. (Opsional: purge via Cloudflare API.)

**Domain**: setiap domain didaftarkan sebagai *Custom Domain* pada Worker `web`. DNS domain harus dikelola di akun Cloudflare yang sama.

---

## 6. Model Data (D1, gambaran awal)

> Semua tabel konten punya `site_id`. Semua timestamp dalam UTC.
> Kolom teks multi-bahasa disimpan di tabel `*_translations` (bukan kolom per bahasa).

- **sites**: `id, slug, name, theme_slug, default_locale, enabled_locales (json), status, settings (json: logo, kontak, sosial, analytics id, dll.), modules (json flags), created_at, updated_at`
- **domains**: `id, site_id, hostname (unique), is_primary`
- **pages**: `id, site_id, slug, template, status (draft/published), published_at, updated_at`
- **page_translations**: `page_id, locale, title, blocks (json), seo_title, seo_description, og_image_id`
- **posts**: `id, site_id, slug, author_id, cover_media_id, status, published_at, updated_at`
- **post_translations**: `post_id, locale, title, excerpt, content (json Tiptap), seo_title, seo_description, faq (json)`
- **categories / tags** + tabel relasi (`site_id` wajib)
- **authors**: `id, site_id, name, bio, avatar_media_id, links (json)` (untuk E-E-A-T)
- **media**: `id, site_id, r2_key, mime, size, width, height, alt (json per locale), folder, created_at`
- **navigation**: `id, site_id, locale, location (header/footer), items (json)`
- **redirects**: `id, site_id, from_path, to_path, code (301/302)`
- **contact_messages**: `id, site_id, name, email, phone, message, meta (json), status (new/read/archived), created_at`
- **audit_log**: `id, actor, site_id, action, entity, entity_id, diff (json), created_at`

Fase 4 (rancang ruang, belum dibuat): `products, product_variants, product_translations, carts, orders, order_items, payments, chat_conversations, chat_messages`.

---

## 7. Sistem Blok

- Setiap tipe blok didefinisikan di `packages/blocks` dengan **schema Zod** (kontrak data) dan versi (`v`).
- Blok inti Fase 1: `hero, rich_text, image, gallery, features, cta, testimonials, faq, contact_form, post_list, stats, logo_cloud, embed`.
- Fase 2: `tool` (merujuk ke alat interaktif terdaftar), `video`, `animated_section`.
- Admin menyediakan **block editor**: tambah, urutkan, edit, preview.
- Blok `faq` otomatis menghasilkan schema `FAQPage`.

---

## 8. Multi-bahasa & Dark Mode

### i18n
- Locale awal: `id`, `en`. Default per situs (`sites.default_locale`).
- URL: default tanpa prefix, bahasa lain dengan prefix (`/en/`).
- `hreflang` + `x-default` di setiap halaman. Sitemap mencakup semua locale.
- String UI tema dari file kamus per locale.
- Admin: editor per locale + tombol "buat draf terjemahan dengan AI" (Fase 3).
- Kalau terjemahan tidak tersedia: tampilkan bahasa default atau sembunyikan link bahasa (bisa diatur).

### Dark/Light
- Token warna per tema untuk `light` & `dark` (CSS variables).
- Default mengikuti `prefers-color-scheme`. Toggle manual disimpan di cookie.
- Pilihan diterapkan **di server** (dari cookie) supaya tidak ada flash saat load.

---

## 9. SEO & GEO

### SEO
- Per halaman: `title`, `meta description`, `canonical`, Open Graph, Twitter card.
- **OG image otomatis** (generate di Worker) jika tidak diisi.
- `sitemap.xml` (dengan index per locale) & `robots.txt` **dinamis per domain**.
- **JSON-LD**: `Organization`/`LocalBusiness`, `WebSite`, `BreadcrumbList`, `Article`, `FAQPage`; nanti `Product`.
- Manajer **redirect 301** di admin.
- **IndexNow** dikirim saat publish.
- URL bersih, heading hierarki benar, gambar wajib punya alt.

### GEO (AI search)
- `llms.txt` per domain (ringkasan situs + link konten penting), dibuat dinamis.
- HTML semantik dan bersih; ringkasan/TL;DR di artikel; blok FAQ.
- Info penulis & bisnis jelas (E-E-A-T).
- Kebijakan bot AI diatur lewat robots.txt + pengaturan crawler Cloudflare (dapat dikonfigurasi per situs).

---

## 10. Performa

- Target: **LCP < 2.5s, CLS < 0.1, INP < 200ms** di mobile.
- Zero-JS by default; islands dengan `client:visible` / `client:idle`.
- Edge cache HTML (lihat bagian 5) + aset statis immutable dengan hash.
- Gambar: AVIF/WebP, `srcset`/`sizes`, lazy load, dimensi eksplisit (anti-CLS).
- Font self-host + subset + `font-display: swap`; preload font utama.
- Prefetch link (Astro prefetch), View Transitions.
- **Lighthouse CI** di pipeline dengan budget performa; build gagal jika di bawah ambang.

---

## 11. Keamanan

- **Admin** di Worker terpisah, dilindungi **Cloudflare Access**. Middleware admin **memverifikasi JWT Access** (header `Cf-Access-Jwt-Assertion`) sebagai lapis kedua.
- Kode `apps/web` hanya melakukan **baca** konten. Penulisan hanya untuk data publik terbatas (pesan kontak, nanti pesanan), lewat endpoint tervalidasi Zod.
- **Turnstile** + **rate limiting** di semua form publik.
- **Security headers**: CSP ketat (nonce untuk inline script jika perlu), HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors`.
- Konten rich text **disanitasi saat disimpan** dan dirender dari JSON (bukan HTML mentah).
- Upload media: validasi MIME & ukuran, nama file acak, tidak ada eksekusi.
- Secrets via `wrangler secret`, tidak pernah di repo.
- **Backup**: D1 Time Travel + export terjadwal ke R2.
- **Audit log** untuk setiap perubahan di admin.
- Dependency update otomatis (Dependabot/Renovate).
- Fase 4: pembayaran pakai **hosted checkout** gateway (data kartu tidak lewat server), verifikasi signature webhook, idempotency.

---

## 12. Dashboard Admin (`apps/admin`)

- **Site switcher** di header (pilih website yang dikelola) + tampilan "Semua situs".
- Menu per situs: **Halaman** (block editor), **Blog**, **Media**, **Navigasi**, **Redirect**, **Pesan masuk**, **Pengaturan** (tema, bahasa, modul, SEO default, integrasi).
- **Inbox gabungan** pesan kontak dari semua situs.
- Draft → Preview (render dengan tema asli) → Publish.
- Tambah situs baru: wizard (nama, slug, tema, bahasa, domain) + checklist langkah domain di Cloudflare.
- Responsif (bisa dipakai dari HP).
- Dark/light juga untuk admin.

---

## 13. Fitur Lanjutan (rancangan)

### Animasi & transisi (Fase 2)
- View Transitions antar halaman.
- CSS & scroll-driven animations untuk efek ringan.
- Library animasi (mis. Motion/GSAP) **hanya dimuat oleh tema/blok yang membutuhkan**.
- Hormati `prefers-reduced-motion`.

### Media library (Fase 2)
- Upload langsung ke R2 (signed upload), folder, pencarian, alt per locale, crop/focal point.
- Tipe: gambar, PDF/dokumen, audio, video kecil; video besar via Stream.

### Alat interaktif / tools (Fase 2)
- Setiap alat = komponen island terdaftar di `packages/modules/tools` dengan konfigurasi (schema Zod) yang bisa diatur dari admin.
- Dipasang ke halaman lewat blok `tool`.
- Logika sederhana di browser; logika rahasia/berbasis data lewat API Worker.

### AI (Fase 3)
- **Admin**: bantu tulis/ringkas artikel, draf terjemahan, saran meta SEO, alt text otomatis.
- **Website**: chatbot per situs yang menjawab dari konten situs itu (RAG: Vectorize, index diperbarui saat publish via Queue).
- Semua panggilan lewat **AI Gateway** (logging, rate limit, kontrol biaya). Bisa dimatikan per situs.

### Live chat (Fase 4)
- Widget chat di website → Durable Object per percakapan (WebSocket).
- Inbox chat gabungan di admin; notifikasi.
- Opsi: AI menjawab dulu, handoff ke pemilik atau ke WhatsApp.

### Toko online (Fase 4)
- Modul `shop`: produk, varian, stok, keranjang, checkout, pesanan, status pembayaran.
- Payment gateway lokal dengan hosted checkout + webhook (di `apps/jobs`).
- Email pesanan & update stok via Queues. Transaksi stok konsisten.
- Schema `Product` untuk SEO.

---

## 14. Fase Pengerjaan & Kriteria Penerimaan

### Fase 0: Setup
- Monorepo pnpm, TypeScript strict, ESLint/Prettier, Vitest, Playwright.
- `apps/web` & `apps/admin` ter-deploy ke Workers (environment `staging` & `production`).
- D1, R2, KV dibuat; binding di `wrangler` config; migrasi Drizzle jalan.
- `CLAUDE.md` berisi konvensi singkat.
- ✅ **Selesai jika**: deploy staging berhasil, migrasi jalan, tes contoh lulus di CI.

### Fase 1: Fondasi
- Tenant resolver + cache + `content_version`.
- Tema `_base` + 1 tema kedua yang desainnya berbeda jelas.
- Sistem blok inti, halaman, blog, kontak (Turnstile + email notifikasi).
- i18n (id/en), dark/light tanpa flash.
- SEO lengkap (bagian 9), `llms.txt`, security headers, redirect.
- Admin: site switcher, block editor, blog editor, inbox, pengaturan, wizard situs baru, dilindungi Access.
- ✅ **Selesai jika**: 2 situs demo di 2 domain berbeda tampil dengan desain berbeda; semua konten dikelola dari 1 admin; Lighthouse mobile ≥ 90 di semua kategori; tes Playwright lulus di 3 viewport (HP, tablet, desktop); tidak ada query tanpa `site_id` (dicek oleh tes).

### Fase 2: Konten Kaya
- Media library, animasi & transisi, blok tambahan, modul tools (contoh: 1 kalkulator).
- ✅ **Selesai jika**: upload & pakai media dari admin; 1 alat interaktif terpasang di situs demo; performa tetap memenuhi budget.

### Fase 3: AI
- Asisten AI di admin, terjemahan AI, chatbot per situs berbasis konten.
- ✅ **Selesai jika**: chatbot menjawab hanya dari konten situsnya sendiri; biaya & log terlihat di AI Gateway; bisa dimatikan per situs.

### Fase 4: Interaksi & Jualan
- Live chat + inbox; modul toko + pembayaran + email pesanan.
- ✅ **Selesai jika**: alur beli end-to-end jalan di mode sandbox gateway; webhook terverifikasi & idempotent; chat realtime berfungsi antar perangkat.

---

## 15. Konvensi Kerja untuk Claude Code

- Kerjakan **satu fase per waktu**; pecah jadi tugas kecil, commit kecil dengan pesan jelas.
- Setiap fitur baru: tulis/ubah **tes** dulu atau bersamaan.
- Semua query lewat helper di `packages/db` yang **mewajibkan `siteId`**.
- Semua input eksternal divalidasi **Zod**.
- Jangan menambah dependency berat tanpa alasan; catat alasan di PR/commit.
- Jangan pernah menaruh secret di kode.
- Kalau ada keputusan arsitektur yang menyimpang dari dokumen ini, **tanyakan dulu ke pemilik** dan catat keputusannya di `docs/decisions/` (format ADR singkat).
- Cek dokumentasi terbaru Astro & Cloudflare sebelum memakai API yang spesifik versi.

---

## 16. Keputusan yang Masih Terbuka

1. React atau Svelte untuk islands & admin UI.
2. Penyedia email notifikasi (Cloudflare Email Service vs Resend).
3. Payment gateway yang dipakai (Fase 4).
4. Domain untuk dashboard admin.
5. Kebijakan bot AI default (izinkan semua / pilih-pilih).

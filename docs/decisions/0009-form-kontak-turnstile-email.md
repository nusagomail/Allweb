# 0009: Form kontak, Turnstile, rate limit, dan email notifikasi

- **Status:** Diterima (pemilik, 2026-12-03). Menutup BLUEPRINT §16 no. 2 (penyedia email).
- **Konteks:** Fase 1 tugas 7 butuh form kontak publik yang aman (BLUEPRINT §11: Turnstile + rate limit + validasi Zod) dan pemberitahuan email ke pemilik situs.
- **Keputusan:**
  - **Email:** **Cloudflare Email Service** (binding `send_email`, tanpa kunci API). Pemberitahuan dikirim ke alamat tujuan yang sudah diverifikasi di Email Routing (gratis di semua paket). Pengirim (`CONTACT_FROM`) harus di domain yang di-onboard ke Email Service. Binding `EMAIL` dan `CONTACT_FROM` baru ditambahkan ke `wrangler.jsonc` setelah pemilik menyiapkan domain; sebelum itu pesan tetap tersimpan di D1 (inbox admin, tugas 15). Penerima per situs: `sites.settings.contact.notifyEmail`.
  - **Alur:** form HTML biasa → `POST /api/contact` → redirect 303 ke halaman asal dengan `?contact=<status>&form=<idBlok>#<idBlok>`. Tidak ada island; satu-satunya skrip adalah widget Turnstile dari `challenges.cloudflare.com`. Urutan: honeypot (`website`) → rate limit → Zod → Turnstile → simpan D1 → email via `waitUntil` (gagal kirim email tidak membatalkan pesan). Origin dicek oleh Astro (`security.checkOrigin`).
  - **Rate limit:** binding Workers Rate Limiting `CONTACT_RATE_LIMIT`, 5 kiriman / 60 detik per situs + IP (`cf-connecting-ip`). IP tidak disimpan di database.
  - **Turnstile:** `TURNSTILE_SITE_KEY` (var publik) + `TURNSTILE_SECRET_KEY` (secret). Kunci uji resmi Cloudflare (`1x00000000000000000000AA`, selalu lolos) dipakai lokal, preview, dan staging sampai widget sungguhan dibuat; kunci uji otomatis dipasangkan dengan secret ujinya. Production tanpa site key = form nonaktif (pengunjung melihat pesan "belum aktif").
  - Logika ada di `@allweb/module-contact`; tampilan di tema (`themes/_base/blocks/ContactForm.astro`).
- **Konsekuensi:** Tugas 10 (CSP) wajib mengizinkan `https://challenges.cloudflare.com` di `script-src` dan `frame-src` untuk halaman yang punya form kontak. Selama staging memakai kunci uji, staging tidak terlindungi dari bot (hanya rate limit + honeypot).

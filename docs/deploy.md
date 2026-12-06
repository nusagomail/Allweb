# Deploy (Workers Builds)

Setiap app adalah Worker terpisah yang terhubung ke repo `nusagomail/Allweb` lewat Workers Builds.

Alur (ADR 0005): **PR → preview** (resource staging) · **merge ke `main` → staging otomatis** · **branch `production` → production** (hanya dengan persetujuan pemilik).

| Worker (dashboard)          | Branch       | Env build                | Root directory | Build command    | Deploy command                                                        |
| --------------------------- | ------------ | ------------------------ | -------------- | ---------------- | --------------------------------------------------------------------- |
| `allweb` (production)       | `production` | (tidak ada)              | `apps/web`     | `pnpm run build` | `npx wrangler deploy`                                                 |
| `allweb` (preview per PR)   | branch lain  | (tidak ada)              | `apps/web`     | `pnpm run build` | `npx wrangler preview`                                                |
| `allweb-staging`            | `main`       | `CLOUDFLARE_ENV=staging` | `apps/web`     | `pnpm run build` | `npx wrangler d1 migrations apply DB --remote && npx wrangler deploy` |
| `allweb-admin-staging`      | `main`       | `CLOUDFLARE_ENV=staging` | `apps/admin`   | `pnpm run build` | `npx wrangler deploy`                                                 |
| `allweb-admin` (production) | belum dibuat | –                        | `apps/admin`   | –                | –                                                                     |
| `allweb-jobs-staging`       | `main`       | (tidak ada)              | `apps/jobs`    | `true`           | `npx wrangler deploy --env staging`                                   |

URL: production `https://allweb.nusagomail.workers.dev`, staging `https://allweb-staging.nusagomail.workers.dev`, admin staging `https://allweb-admin-staging.nusagomail.workers.dev` (wajib login).

## Keamanan admin (BLUEPRINT §11)

1. **Cloudflare Access** di edge: aplikasi Access `allweb-admin-staging - Cloudflare Workers` (tim `throbbing-glitter-55a4.cloudflareaccess.com`) melindungi Worker `allweb-admin-staging`. Kebijakan: hanya **anggota akun Cloudflare** ini (login dengan akun Cloudflare). Tambah pengguna lain = undang ke akun Cloudflare, atau tambahkan kebijakan email di Zero Trust → Access → Applications.
2. **Middleware** `apps/admin/src/middleware.ts` memverifikasi JWT `Cf-Access-Jwt-Assertion` (issuer tim + AUD aplikasi) memakai `@allweb/auth`. Gagal tertutup: tanpa `ACCESS_AUD` valid semua request 403.
3. URL preview per versi dimatikan (`preview_urls: false`), dan preview build admin tidak dipakai.

Admin production: buat aplikasi Access production dulu, isi `ACCESS_AUD` di konfigurasi production, baru hubungkan Worker `allweb-admin` ke branch `production` (butuh persetujuan pemilik).

Pemeriksaan kode (format, typecheck, lint, tes, build, E2E) berjalan di GitHub Actions: `.github/workflows/ci.yml`.

## Rilis ke production (hanya setelah pemilik setuju)

1. Pastikan staging sudah dicek dan CI di `main` hijau.
2. Kalau ada migrasi baru, terapkan dulu ke D1 production (lihat `packages/db/README.md`).
3. Majukan branch `production` ke commit `main` yang sudah dicek (fast-forward): `git push origin <sha-main>:refs/heads/production`.
4. Workers Builds otomatis membangun dan mendeploy Worker `allweb`. Cek URL production.

Rollback: majukan `production` ke commit lama, atau pakai **Rollback** di dashboard Worker `allweb` (Deployments).

Catatan:

- **Root directory wajib folder app**, bukan `/`. Dari root repo, Wrangler gagal dengan pesan "application detection logic has been run in the root of a workspace".
- `pnpm install` di folder app tetap memasang seluruh workspace (pnpm membaca `pnpm-workspace.yaml` di folder induk).
- Nama Worker di dashboard harus sama dengan `name` di `wrangler.jsonc` folder tersebut.
- **Admin jangan di-deploy sebelum Cloudflare Access aktif** (BLUEPRINT §11).
- Pemisahan staging/production: konfigurasi utama = production, `env.staging` = staging. Environment dipilih **saat build** lewat `CLOUDFLARE_ENV=staging` (Worker staging bernama `<name>-staging`). Staging dibangun otomatis dari `main` oleh Worker `allweb-staging`.

## Resource Cloudflare (dibuat 2026-12-03, lokasi APAC)

| Binding      | Production                                                     | Staging                                                     |
| ------------ | -------------------------------------------------------------- | ----------------------------------------------------------- |
| `DB` (D1)    | `allweb-production` (`5632edc9-e5ea-40e6-a81b-10b771ee42b7`)   | `allweb-staging` (`67bb7260-b2b8-4121-b05f-17e1267f9c2f`)   |
| `MEDIA` (R2) | `allweb-media-production`                                      | `allweb-media-staging`                                      |
| `CACHE` (KV) | `allweb-cache-production` (`98e3b971199142ae93a239729f0edf00`) | `allweb-cache-staging` (`9c317257e6de41648f7002a447cd257b`) |

**Preview per PR** (Workers Previews, deploy command `npx wrangler preview`, root directory `/apps/web`) memakai blok `previews` di `wrangler.jsonc` yang selalu menunjuk resource **staging**, tidak pernah production.

ID resource bukan rahasia (aman ada di repo); akses tetap memerlukan kredensial akun.

**AI (ADR 0028):** Workers AI (binding `AI`) lewat AI Gateway `allweb-staging` (dibuat
2026-12-05: rate limit 30/menit, batas biaya $0,50/hari, log aktif) hanya untuk staging &
preview. Production belum punya gateway; AI mati sampai pemilik setuju.

**Live chat (ADR 0033):** Durable Object `ChatRoom` di Worker web (migrasi DO `v1-chat-room`),
dipakai juga oleh admin lewat `script_name`. Variabel `LIVE_CHAT`: `"1"` di staging & preview, `"0"` di
production (mati sampai pemilik setuju). Preview Worker `allweb` mengikat DO milik `allweb-staging` (urutan deploy: staging dulu bila kelas DO berubah),
jadi percakapan dari preview tampil di admin staging. Rate limit binding `LIVE_CHAT_RATE_LIMIT`
(namespace 1005 production, 1006 staging/preview). Nyalakan per situs: admin → Pengaturan → Modul → Live chat.

## Data situs per environment

Website publik hanya melayani hostname yang terdaftar di tabel `domains` (tenant resolver). Hostname lain → 404.

- **Lokal/E2E:** `pnpm --filter @allweb/web db:local` (migrasi + `seed/local.sql` + konten `seed/content-local.sql` + gambar demo ke R2 lokal).
- **Staging:** `packages/db/seed/staging.sql` mendaftarkan `allweb-staging.nusagomail.workers.dev` dan URL preview branch sesi (sudah diterapkan 2026-12-03). Konten demo (halaman, blog, media): `seed/content-staging.sql` + file `seed/media/*.svg` dan `video.mp4` ke bucket `allweb-media-staging` di `<siteId>/demo/<file>`. **Menerapkan ulang `content-staging.sql` menghapus semua konten situs demo staging.**
- **Dua situs demo staging (ADR 0020):** Situs Demo Staging (tema Dasar) di `allweb-staging.nusagomail.workers.dev`; **Rumah Pesisir** (tema Samudra) di `main-allweb.nusagomail.workers.dev`. Alamat kedua adalah preview otomatis branch `main` dari Worker `allweb` (kode `main` terbaru, resource staging), jadi tidak perlu domain. Kontennya `seed/content-staging-pesisir.sql`, file terpisah sehingga menerapkannya tidak menyentuh situs demo pertama.
- **Situs bisnis Multi… (ADR 0042):** satu situs per tema industri, alamat sementara `<alias>-allweb.nusagomail.workers.dev` (mis. `multiweb-allweb.nusagomail.workers.dev`). Alamat ini adalah **Preview bernama** Worker `allweb` (kode `main` terbaru, resource staging): deploy command Preview `main` di Workers Builds = `npx wrangler preview && node scripts/preview-aliases.mjs`, yang membuat/memperbarui satu Preview per alias di `apps/web/preview-aliases.json`. Data situs & konten: `seed/industry-staging.sql` (lokal/E2E: `seed/industry-local.sql`, hostname `<alias>.localhost`). **Menerapkan ulang file ini menghapus isi situs-situs itu**; setelah pemilik mengedit di admin, ubah lewat admin saja. Domain asli: tambahkan di halaman **Domain** situs lalu jadikan utama.
- **Production:** belum ada situs. Sebelum rilis berikutnya, daftarkan situs & domain production lewat admin production (menu **+ Situs baru** dan halaman **Domain**, ADR 0018). Tanpa itu `allweb.nusagomail.workers.dev` akan menampilkan 404.
- Setelah mengubah `domains` langsung lewat SQL, cache KV hostname (`tenant:host:<hostname>`) bertahan sampai 5 menit. Hapus key itu untuk efek langsung.

## Form kontak (ADR 0009)

Status sekarang: lokal, preview, dan staging memakai **kunci uji** Turnstile (selalu lolos). Email pemberitahuan **belum** dikirim; pesan tetap tersimpan di tabel `contact_messages`. Production: form tampil "belum aktif" sampai langkah 1 selesai.

Langkah yang dilakukan **pemilik** (Claude menyiapkan konfigurasinya setelah itu):

1. **Turnstile** (gratis): Cloudflare dashboard → **Turnstile** → **Add widget**. Nama: `allweb-production`, mode **Managed**, hostname: domain-domain situs production. Buat juga `allweb-staging` untuk `allweb-staging.nusagomail.workers.dev`. Kirim **Site Key** ke Claude (bukan rahasia). **Secret Key** disimpan sendiri lewat `npx wrangler secret put TURNSTILE_SECRET_KEY` (production) dan `npx wrangler secret put TURNSTILE_SECRET_KEY --env staging` (staging); jangan ditempel di chat.
2. **Email**: domain pengirim harus ada di Cloudflare. Dashboard → **Compute → Email Service** → aktifkan **Email Routing** dan **Email Sending** untuk domain itu (Cloudflare menambahkan record DNS).
3. **Alamat penerima**: Email Service → Email Routing → **Destination Addresses** → tambahkan email Anda, lalu klik link verifikasi di kotak masuk.
4. Beri tahu Claude: domain pengirim (mis. `noreply@domainanda.com`) dan email penerima. Claude lalu menambahkan binding `send_email` (`EMAIL`) + var `CONTACT_FROM` di `wrangler.jsonc` dan mengisi `settings.contact.notifyEmail` situs.

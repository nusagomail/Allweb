# Inventaris Skills & Plugin

> Fase 0, tugas 1 (WORKPLAN Bagian A). Status: **DISETUJUI & TERPASANG** (2026-12-03): 2a dan 2b.
> Tanggal pemeriksaan: 2026-12-03.

## 1. Sudah terpasang (dari akun claude.ai, otomatis tersedia di setiap sesi)

Semua plugin di bawah ini berasal dari **Anthropic Plugin Directory** (sumber resmi). Plugin ini disinkronkan dari akun pemilik, jadi tidak perlu dipasang ulang dan tidak perlu disimpan di repo.

| Plugin                   | Versi  | Dipakai untuk (BLUEPRINT/WORKPLAN)                                                                                                                                              |
| ------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **cloudflare**           | 1.0.4  | Workers, D1, R2, KV, Queues, Wrangler, Durable Objects, Agents SDK, Turnstile, Email Service, web-perf, Cloudflare One (Access). Membawa MCP server resmi `mcp.cloudflare.com`. |
| **superpowers**          | 7.0.2  | Brainstorming, writing-plans, TDD, systematic debugging, verification, subagent-driven development.                                                                             |
| **frontend-design**      | 1.1.1  | Desain tema yang khas (Fase 1–2).                                                                                                                                               |
| **feature-dev**          | 1.0.1  | Alur pengembangan fitur terstruktur.                                                                                                                                            |
| **code-review**          | 1.0.1  | Review PR.                                                                                                                                                                      |
| **pr-review-toolkit**    | 1.0.1  | Review PR mendalam (tes, error handling, tipe).                                                                                                                                 |
| **claude-md-management** | 1.0.0  | Menjaga `CLAUDE.md` tetap akurat.                                                                                                                                               |
| **hookify**              | 0.1.1  | (Opsional) mencegah kesalahan berulang lewat hooks.                                                                                                                             |
| **skill-creator**        | n/a    | Membuat skill proyek (WORKPLAN A5).                                                                                                                                             |
| **claude-security**      | 0.13.1 | Plugin keamanan resmi: scan kerentanan di setiap akhir fase.                                                                                                                    |

Bawaan Claude Code yang juga relevan: `/security-review`, `/code-review`, `/simplify`.
Chromium + Playwright sudah terpasang di lingkungan cloud.

Plugin lain yang aktif di akun (legal, keuangan, sales, bio-research, manufaktur, dan lain-lain) **tidak relevan** untuk proyek ini. Tidak berbahaya, tapi menambah "kebisingan". Pemilik boleh menonaktifkannya di pengaturan claude.ai (opsional).

## 2. Disetujui pemilik & terpasang

### 2a. Skill Astro (komunitas): `incluud/astro-agent-skills`

| Item                   | Detail                                                                                                                                                                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sumber                 | https://github.com/incluud/astro-agent-skills                                                                                                                                                                                                                                     |
| Commit (pin)           | `4b4355ecea8ef4f68c9025f3de5a73c27df59310` (2026-04-23)                                                                                                                                                                                                                           |
| Lisensi                | MIT                                                                                                                                                                                                                                                                               |
| Yang dipasang          | Hanya 2 skill: `astro-best-practices` dan `docs-lookup` (masing-masing ±100 baris). Skill lain di repo (create-component, content-collection, add-integration, migrate) tidak dipasang karena tumpang tindih atau tidak dibutuhkan.                                               |
| Cara pasang            | ✅ Terpasang di `.claude/skills/astro-best-practices/` dan `.claude/skills/docs-lookup/` (lisensi: `.claude/skills/LICENSE-incluud-astro-agent-skills`). Disalin file `SKILL.md` ke `.claude/skills/<nama>/` di repo (scope project), dengan catatan sumber dan commit di header. |
| Kebutuhan yang ditutup | Astro SSR, islands, aksesibilitas, hidrasi minimal (A3: "Astro SSR, islands…").                                                                                                                                                                                                   |
| **Pemeriksaan A4**     | ✅ **Lolos.** Seluruh isi repo (753 baris, 6 SKILL.md + README) dibaca penuh. Hanya teks panduan. Tidak ada script, hook, perintah jaringan, akses file di luar proyek, kode ter-obfuscate, atau instruksi mengabaikan aturan.                                                    |
| Catatan                | Ditulis untuk Astro 6, sedangkan versi Astro terbaru saat ini **7.4.14**. Skill ini hanya dipakai sebagai panduan umum; API spesifik versi tetap dicek di dokumentasi resmi (lihat 2b).                                                                                           |

### 2b. MCP dokumentasi resmi (vendor), **perlu verifikasi**

| Kandidat           | Sumber                                                                          | Alasan                                                                                     | Status                                                                                                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Astro Docs MCP** | Resmi dari Astro (`https://mcp.docs.astro.build/mcp`, menurut pengetahuan saya) | Diutamakan WORKPLAN A2 langkah 4, karena selalu mengikuti dokumentasi terbaru.             | ✅ Terverifikasi: server menjawab `initialize` sebagai "Astro Docs server"; perintah `claude mcp add --transport http astro-docs https://mcp.docs.astro.build/mcp` tercantum di docs.astro.build/en/guides/build-with-ai/. |
| **Svelte MCP**     | Resmi dari tim Svelte (`https://mcp.svelte.dev/mcp`, menurut pengetahuan saya)  | Kita memilih Svelte. MCP ini memberi dokumentasi Svelte terbaru plus pengecek kode Svelte. | ✅ Terverifikasi: server menjawab `initialize` sebagai "Svelte MCP" ("The official Svelte MCP server implementation").                                                                                                     |

Terpasang lewat `.mcp.json` di root repo (scope project). Akses jaringan ke `docs.astro.build`, `mcp.docs.astro.build`, `svelte.dev`, `mcp.svelte.dev` diberikan lewat environment cloud pribadi baru **"Allweb platform"** (disetujui pemilik). Environment Default tidak diubah. Server MCP remote tidak bisa di-pin ke commit; keduanya dikelola langsung oleh vendor resmi.

### 2c. Skill desain UI/UX (komunitas), disetujui pemilik 2026-12-04

Permintaan pemilik: tampilan situs lebih modern. Pemilik memilih memasang keduanya.

| Item               | `ui-ux-pro-max`                                                                                                                                                                                                          | `frontend-ui-engineering`                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Sumber             | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill                                                                                                                                                                  | https://github.com/addyosmani/agent-skills                                                                                   |
| Commit (pin)       | `6bebbb93e759b849b259e86804f1b281aacd3ddc` (2026-12-04)                                                                                                                                                                  | `57d90c8b288b6d87787e6451f24af6e095ef4488` (2026-12-02)                                                                      |
| Lisensi            | MIT (`.claude/skills/LICENSE-nextlevelbuilder-ui-ux-pro-max-skill`)                                                                                                                                                      | MIT (`.claude/skills/LICENSE-addyosmani-agent-skills`)                                                                       |
| Yang dipasang      | `.claude/skills/ui-ux-pro-max/`: SKILL.md, `references/`, `data/` (CSV/JSON ±3,5 MB), `scripts/*.py` (tanpa folder tes). Skill lain di repo (banner, brand, slides, dll.) tidak dipasang.                                | `.claude/skills/frontend-ui-engineering/`: SKILL.md + `references/shared/accessibility-checklist.md`                         |
| Kegunaan           | Arah desain (gaya, palet, pasangan font, 141 aturan UX), panduan stack `astro`/`svelte`                                                                                                                                  | Kualitas UI: aksesibilitas WCAG AA, responsif, menghindari "tampilan buatan AI"                                              |
| **Pemeriksaan A4** | ✅ SKILL.md & references dibaca penuh, hanya teks panduan. Skrip Python hanya pustaka standar: membaca CSV lokal, tanpa jaringan, tanpa `subprocess`/`eval`; menulis file hanya bila diminta (`--persist`). Tanpa hook.  | ✅ Dibaca penuh. Hanya teks panduan; tanpa skrip, hook, atau perintah jaringan (checklist menyebut alat axe/pa11y opsional). |
| Catatan pemakaian  | Jalankan dengan `python3 -I .claude/skills/ui-ux-pro-max/scripts/search.py "<kata kunci>" --stack astro`. Hasil = saran, bukan perintah: CLAUDE.md, ADR, dan kontrak tema tetap menang (tanpa CDN font, tanpa Tailwind). | Contoh berbentuk React/Tailwind; terapkan prinsipnya ke Astro + Svelte + CSS biasa.                                          |

## 3. Ditolak

| Kandidat                                                                                                                        | Sumber / commit                                                  | Alasan                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `delineas/astro-framework-agents`                                                                                               | `3e32c91` (2026-04-01), MIT                                      | Pemeriksaan keamanan lolos (grep pola berbahaya pada ±10.600 baris + SKILL.md utama dibaca penuh, tanpa script/hook). **Ditolak karena isinya usang**: masih menganjurkan output mode `hybrid` yang sudah dihapus sejak Astro 5. Ukurannya besar dan separuhnya materi tutorial pemula. |
| `astrolicious/agent-skills`                                                                                                     | `cb4839f` (2026-03-20), MIT (di frontmatter, tanpa file LICENSE) | Aman (1 file, 146 baris, dibaca penuh), tapi terlalu tipis: isinya hanya daftar perintah CLI dasar dan tidak menambah nilai dibanding dokumentasi resmi.                                                                                                                                |
| `anthropics/skills` → `webapp-testing`                                                                                          | `6e83444` (2026-12-01), Apache-2.0                               | Resmi dan aman, tapi berbasis **Python** Playwright, sedangkan proyek memakai Playwright TypeScript (`@playwright/test`). Tumpang tindih.                                                                                                                                               |
| `anthropics/skills` → `frontend-design`, `skill-creator`, `mcp-builder`                                                         | sama                                                             | Sudah tersedia lewat plugin terpasang (duplikat).                                                                                                                                                                                                                                       |
| Plugin SEO komunitas di Anthropic Directory (SEO-AEO-GEO Ultimate, SearchFit SEO, SEO Audit, seo-geo-consultant, dan lain-lain) | n/a                                                              | Tidak diperiksa mendalam. Cakupannya lebar dan tumpang tindih, dan WORKPLAN A5 menetapkan skill proyek sendiri `seo-geo-check`.                                                                                                                                                         |
| Plugin `playwright` (MCP Microsoft)                                                                                             | Anthropic Directory                                              | Tidak perlu sekarang. Playwright sudah terpasang dan dipakai langsung lewat tes. Bisa dipertimbangkan lagi di Fase 1.                                                                                                                                                                   |

## 4. Area tanpa skill khusus

Drizzle ORM, Tailwind CSS, Tiptap, Zod: tidak ada skill resmi. Pegangannya dokumentasi resmi masing-masing plus tes. SEO & GEO serta konvensi proyek akan dibuat sebagai skill proyek sendiri (A5), setelah polanya terbentuk di akhir Fase 0 dan Fase 1.

## 5. Skill proyek (WORKPLAN A5, dibuat 2026-12-04)

Ada di `.claude/skills/` repo ini, ditulis sendiri berdasarkan pola kode Fase 0–1, tanpa script
dan tanpa akses jaringan. Setiap path dan perintah yang dirujuk sudah dicek ada di repo.

| Skill           | Kapan dipakai                                                                           |
| --------------- | --------------------------------------------------------------------------------------- |
| `add-site`      | Menambah situs/bisnis baru, memasang domain (wizard admin, Custom Domain, cek koneksi). |
| `create-theme`  | Tema/desain baru atau mengubah tema (kontrak, scope CSS, kontras, checklist).           |
| `create-block`  | Tipe blok baru atau mengubah data blok (schema, form admin, render `_base`, tes).       |
| `db-change`     | Perubahan skema D1/Drizzle (migrasi, `site_id`, staging dulu, rollback).                |
| `seo-geo-check` | Cek SEO & GEO per halaman/situs sebelum tayang atau setelah ubah URL/template.          |
| `release`       | Rilis `main` → production (hanya dengan persetujuan pemilik).                           |

Perbarui skill bila konvensi berubah (mis. ADR baru), di PR yang sama dengan perubahan kodenya.

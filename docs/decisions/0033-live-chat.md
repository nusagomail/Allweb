# 0033 — Live chat (Durable Object per percakapan)

**Status:** Diterima (2026-12-05, Fase 4 tugas 1)

## Konteks

BLUEPRINT §8/WORKPLAN Fase 4: pengunjung bisa mengobrol langsung dengan pemilik situs. Kriteria:
chat realtime antar perangkat, inbox gabungan di admin, notifikasi, handoff dari chatbot (ADR 0032),
opsi lanjut ke WhatsApp. Platform satu Worker publik untuk semua situs, jadi isolasi per situs wajib.

## Keputusan

- **Satu Durable Object (`ChatRoom`, kelas SQLite) per percakapan**, dinamai `idFromName(<conversationId>)`.
  Kelas diekspor dari Worker `apps/web` lewat entry kustom `src/worker.ts` (membungkus handler Astro).
  Admin memakai binding DO yang sama (`script_name` Worker web). WebSocket Hibernation API
  (`acceptWebSocket` + tag peran, auto-response ping/pong) supaya ruang sepi tidak ditagih durasi.
- **D1 sumber kebenaran.** Tabel `chat_conversations` & `chat_messages` (migrasi `0005_live_chat`),
  ber-`site_id`, FK komposit. DO hanya menyimpan pengikat ruang (`siteId`, `conversationId`; konflik → 409),
  menulis pesan lewat `forSite` lalu menyiarkan. Riwayat dimuat ulang dari D1 saat tersambung.
- **Token pengunjung:** 32 byte acak (base64url) dibuat saat `POST /api/live-chat`; hanya hash SHA-256
  yang disimpan. Dikirim lewat subprotocol WebSocket (`allweb-chat.v1, token.<token>`), tidak di URL,
  jadi tidak masuk log. Origin wajib sama dengan situs.
- **Admin:** socket `/sites/<slug>/chat/<id>/socket` di Worker admin (JWT Cloudflare Access dicek
  seperti halaman lain), diteruskan ke DO dengan peran `agent` + email admin. Inbox per situs dan
  gabungan (`/chat`), lencana belum dibaca, notifier polling 15 detik (`/api/chat/unread`) + notifikasi
  browser opsional. Tutup/buka kembali/hapus tercatat di audit.
- **Batas:** rate limit binding 10 mulai/socket per menit per situs+IP; per koneksi 20 pesan/menit
  (pengunjung), 60 (admin); pesan ≤1000 karakter, ≤500 pesan per percakapan, riwayat 200, frame 4 KB.
- **Handoff:** tombol di chatbot membawa maks 6 pesan terakhir chatbot sebagai pembuka percakapan
  (`origin = bot`). Bila situs mengisi nomor WhatsApp (Pengaturan → Live chat), widget menampilkan
  tautan `wa.me` sebagai alternatif.
- **Notifikasi email** percakapan baru memakai konfigurasi email form kontak (bila ada).
- **Saklar:** modul situs `livechat` + variabel `LIVE_CHAT` (`"1"` staging/preview/lokal, `"0"` production
  sampai pemilik menyetujui rilis). Preview Worker `allweb` mengikat DO milik `allweb-staging`; binding ini hanya bisa dibuat setelah staging mengekspor `ChatRoom`, jadi dinyalakan di PR terpisah sesudah deploy staging pertama (2026-12-05).

## Konsekuensi

- Realtime tanpa layanan pihak ketiga; biaya DO kecil berkat hibernasi.
- Entry Worker kustom: rute socket dilayani sebelum Astro. Migrasi DO (`v1-chat-room`) tercatat di
  wrangler; namespace production baru dibuat saat rilis yang disetujui pemilik.
- Notifikasi admin masih polling (bukan push); cukup untuk volume saat ini, bisa diganti Web Push nanti.
- Lokal: dua proses dev (web & admin) berbagi DO lewat dev registry wrangler.

# @allweb/module-chat

Live chat pengunjung ↔ admin (WORKPLAN Fase 4 tugas 1, ADR 0033).

- `schema.ts`: validasi Zod (mulai percakapan, pesan WebSocket, pengaturan situs `settings.liveChat`).
- `token.ts`: token pengunjung (acak 32 byte; yang disimpan hanya hash SHA-256) & subprotocol WebSocket.
- `conversations.ts`: simpan/baca percakapan & pesan. Semua lewat `SiteScope` (`forSite`).
- `protocol.ts`: pesan WebSocket klien ↔ server dan pembatas laju per koneksi.
- `notify.ts`: email "chat baru" ke pemilik (memakai konfigurasi email form kontak).
- `whatsapp.ts`: tautan `wa.me` untuk pengalihan ke WhatsApp.

Realtime-nya ada di Durable Object `ChatRoom` (`apps/web/src/chat-room.ts`); modul ini tidak
bergantung pada runtime Workers sehingga bisa dites di Node.

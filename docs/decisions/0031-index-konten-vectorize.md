# 0031. Index konten untuk chatbot: Vectorize per situs, diperbarui lewat Queue

- Status: diterima (2026-12-05)
- Terkait: BLUEPRINT §5 (`apps/jobs`), §AI ("RAG: Vectorize, index diperbarui saat publish via
  Queue"), WORKPLAN Fase 3 tugas 4, ADR 0028 (AI Gateway), 0030 (`mapBlockText`)

## Konteks

Chatbot situs (tugas 5) hanya boleh menjawab dari konten situs itu. Butuh index vektor yang
selalu sama dengan yang tampil publik, tanpa memperlambat tombol Terbitkan di admin, dan tanpa
kebocoran antar situs (satu index untuk semua situs).

## Keputusan

1. **Resource staging** (dibuat 2026-12-05 dengan izin pemilik, ADR 0028): Vectorize
   `allweb-content-staging` (1024 dimensi, cosine, metadata index `locale`) dan Queue
   `allweb-index-staging`. Production belum dibuat.
2. **Worker baru `apps/jobs`** (BLUEPRINT §5) = konsumen Queue, di-deploy sebagai
   `allweb-jobs-staging` (`wrangler deploy --env staging`). Tidak melayani HTTP. Konfigurasi
   production sengaja tanpa AI/Vectorize/Queue.
3. **Produser = admin.** Setelah terbit halaman, ganti slug, terbit/jadwal/batal-jadwal artikel,
   dan ubah pengaturan artikel, admin mengirim `{ siteId, kind, id }`. Artikel terjadwal dikirim
   dengan penundaan sampai jam terbit (maks 12 jam; konsumen mengirim ulang bila masih jauh).
   Hanya bila modul AI situs menyala. Gagal kirim tidak menggagalkan publish (dicatat di log).
   Tombol **Index ulang semua konten** di halaman AI untuk menyalakan AI, ganti bahasa, dll.
4. **Konsumen** memuat konten lewat aturan tampil yang sama dengan situs (`getPage`/`getPost`),
   per bahasa aktif: teks (deskripsi + blok lewat `mapBlockText`; artikel: ringkasan + isi + FAQ)
   → potongan ±1.000 karakter di batas kalimat (maks 24 per konten per bahasa) → embedding
   `@cf/baai/bge-m3` (multibahasa) lewat AI Gateway `allweb-staging` (satu panggilan per bahasa)
   → `upsert` dengan **`namespace = siteId`**, ID `p|a:<id>:<bahasa>:<n>`, metadata (judul, path,
   teks, bahasa). Potongan lebih & bahasa yang tidak tampil lagi dihapus.
5. **Isolasi situs**: setiap kueri chatbot nanti wajib memakai `namespace` situs yang
   ditentukan server dari hostname, bukan dari input pengunjung.
6. **Biaya**: embedding tidak memakai kuota harian situs (sangat murah: ±$0,012 per juta token),
   tetapi tetap dibatasi rate limit & batas biaya gateway. Konsumen memproses maks 5 pesan per
   batch, satu batch sekaligus, ulang maks 5 kali dengan jeda.

## Konsekuensi

- Index tertinggal beberapa detik sampai menit setelah terbit (asinkron).
- Konten yang dihapus belum ada (admin belum punya hapus halaman/artikel); bila nanti ada, admin
  wajib mengirim pesan yang sama (konsumen menghapus vektor bila konten hilang).
- Lokal & CI tidak memakai Queue/Vectorize: admin memakai antrean palsu saat `APP_ENV=test`;
  logika index dites dengan embedding & store palsu.
- Production butuh persetujuan pemilik: buat index + queue production, binding di
  `apps/jobs`/`apps/admin`, dan Workers Builds `allweb-jobs`.

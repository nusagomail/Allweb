# 0001: Svelte untuk islands & admin UI

- **Status:** Diterima (pemilik, 2026-12-03)
- **Konteks:** BLUEPRINT §16 no.1 meminta memilih React atau Svelte, lalu dipakai konsisten.
- **Keputusan:** Pakai **Svelte** untuk semua komponen interaktif (islands) di website maupun di admin.
- **Alasan:** JavaScript yang dikirim ke pengunjung lebih kecil (mendukung target Core Web Vitals). Ada MCP resmi Svelte untuk dokumentasi. Pemilik sudah memakai Svelte di repo lain.
- **Konsekuensi:** Tiptap dipakai lewat core API-nya (tanpa wrapper React). Pustaka komponen admin dipilih dari ekosistem Svelte.

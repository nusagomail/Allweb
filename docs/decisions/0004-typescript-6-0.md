# 0004: TypeScript 6.0 (belum 7.x)

- **Status:** Diterima (2026-12-03). Keputusan teknis kecil yang tidak menyimpang dari BLUEPRINT.
- **Konteks:** Versi TypeScript terbaru adalah 7.0.x, tetapi `typescript-eslint` (untuk lint berbasis tipe) baru mendukung `>=4.8.4 <6.1.0`, dan `@astrojs/check` baru mendukung `^5 || ^6`.
- **Keputusan:** Pakai TypeScript **6.0.x** dengan mode strict penuh (lihat `tsconfig.base.json`).
- **Konsekuensi:** Naik ke TS 7 setelah typescript-eslint dan alat Astro mendukungnya. Dependabot/Renovate akan memberi tahu.

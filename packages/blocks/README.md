# @allweb/blocks

Kontrak data blok konten (BLUEPRINT §7, ADR 0007).

- `blockDataSchemas`: schema Zod untuk 13 blok inti: `hero, rich_text, image, gallery, features, cta, testimonials, faq, contact_form, post_list, stats, logo_cloud, embed`.
- `parseBlock(x)`: validasi ketat satu blok (untuk admin). `parseBlocks(list)`: untuk render, blok rusak dilewati.
- `richTextSchema` + `richTextToHtml()`: rich text JSON (Tiptap) → HTML aman.
- `collectMediaIds()`, `resolveImage()`, `BlockContext`: data yang disiapkan halaman sebelum render.
- `faqJsonLd()` + `serializeJsonLd()`: JSON-LD FAQPage.
- `@allweb/blocks/demo`: contoh isi semua blok (dipakai beranda sementara & tes).

Komponen tampilan ada di `themes/_base/blocks/`.

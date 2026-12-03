# modules/contact (`@allweb/module-contact`)

Form kontak publik (Fase 1 tugas 7, ADR 0009).

- `parseContactForm(formData)`: validasi Zod + honeypot + tujuan kembali yang aman.
- `verifyTurnstile(...)`: siteverify Cloudflare; kunci uji resmi dijawab tanpa jaringan.
- `submitContact(formData, deps)`: alur lengkap (rate limit → validasi → Turnstile → simpan lewat
  `forSite` → email via `defer`/`waitUntil`). Tidak bergantung ke Astro, dites dengan D1 sungguhan.
- `buildNotificationEmail(...)`: isi email pemberitahuan (teks + HTML yang di-escape).
- Endpoint: `apps/web/src/pages/api/contact.ts`. Tampilan: `themes/_base/blocks/ContactForm.astro`.

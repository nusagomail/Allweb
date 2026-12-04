-- Data demo STAGING (D1 allweb-staging). Jangan dijalankan di production.
-- Dua situs demo di dua hostname (BLUEPRINT §14 Fase 1, ADR 0020):
--   allweb-staging.nusagomail.workers.dev (+ preview PR branch sesi) → Situs Demo Staging (tema Dasar)
--   main-allweb.nusagomail.workers.dev (preview otomatis branch main) → Rumah Pesisir (tema Samudra)
-- Idempoten. Konten demo: content-staging.sql & content-staging-pesisir.sql (dihasilkan seed/content.ts). Terapkan: npx wrangler d1 execute DB --remote --env staging --file ../../packages/db/seed/staging.sql
-- settings digabung (json_patch), bukan ditimpa: pengaturan lain (mis. email kontak) tetap utuh.
INSERT INTO sites (id, slug, name, theme_slug, default_locale, enabled_locales, status, modules, settings)
VALUES ('5a000000-0000-4000-8000-000000000001', 'demo-staging', 'Situs Demo Staging', '_base', 'id', '["id","en"]', 'active', '{"blog":true}',
  '{"seo":{"description":{"id":"Situs contoh platform Allweb: tips membuat website dan kabar terbaru.","en":"Demo site of the Allweb platform: website tips and news."},"organization":{"legalName":"PT Contoh Demo","address":"Jl. Contoh No. 1, Jakarta","telephone":"+62 21 0000 0000","email":"halo@example.com"}}}'),
  ('5a000000-0000-4000-8000-000000000002', 'demo-pesisir', 'Rumah Pesisir', 'samudra', 'id', '["id","en"]', 'active', '{}',
  '{"seo":{"description":{"id":"Penginapan kecil di tepi Laut Jawa: enam kamar menghadap laut (situs demo).","en":"A small guesthouse on the Java Sea: six sea-facing rooms (demo site)."},"organization":{"legalName":"Rumah Pesisir (demo)","address":"Pulau Contoh, Jawa Tengah","telephone":"+62 000 0000 0000","email":"halo@example.com"}}}')
ON CONFLICT (id) DO UPDATE SET
  slug = excluded.slug, name = excluded.name, theme_slug = excluded.theme_slug,
  default_locale = excluded.default_locale, enabled_locales = excluded.enabled_locales,
  status = excluded.status, modules = excluded.modules,
  settings = json_patch(sites.settings, excluded.settings);

INSERT OR IGNORE INTO domains (id, site_id, hostname, is_primary)
VALUES
  ('5a000000-0000-4000-8000-0000000000d1', '5a000000-0000-4000-8000-000000000001', 'allweb-staging.nusagomail.workers.dev', 1),
  ('5a000000-0000-4000-8000-0000000000d2', '5a000000-0000-4000-8000-000000000001', 'ccr-1d6adfe8-3jv4zm-allweb.nusagomail.workers.dev', 0),
  ('5a000000-0000-4000-8000-0000000000e1', '5a000000-0000-4000-8000-000000000002', 'main-allweb.nusagomail.workers.dev', 1);

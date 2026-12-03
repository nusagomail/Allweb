-- Data demo STAGING (D1 allweb-staging). Jangan dijalankan di production.
-- Hostname workers.dev staging & preview PR (branch sesi) → Situs Demo Staging.
-- Idempoten. Konten demo: content-staging.sql (dihasilkan seed/content.ts). Terapkan: npx wrangler d1 execute DB --remote --env staging --file ../../packages/db/seed/staging.sql
-- settings digabung (json_patch), bukan ditimpa: pengaturan lain (mis. email kontak) tetap utuh.
INSERT INTO sites (id, slug, name, theme_slug, default_locale, enabled_locales, status, modules, settings)
VALUES ('5a000000-0000-4000-8000-000000000001', 'demo-staging', 'Situs Demo Staging', '_base', 'id', '["id","en"]', 'active', '{"blog":true}',
  '{"seo":{"description":{"id":"Situs contoh platform Allweb: tips membuat website dan kabar terbaru.","en":"Demo site of the Allweb platform: website tips and news."},"organization":{"legalName":"PT Contoh Demo","address":"Jl. Contoh No. 1, Jakarta","telephone":"+62 21 0000 0000","email":"halo@example.com"}}}')
ON CONFLICT (id) DO UPDATE SET
  slug = excluded.slug, name = excluded.name, theme_slug = excluded.theme_slug,
  default_locale = excluded.default_locale, enabled_locales = excluded.enabled_locales,
  status = excluded.status, modules = excluded.modules,
  settings = json_patch(sites.settings, excluded.settings);

INSERT OR IGNORE INTO domains (id, site_id, hostname, is_primary)
VALUES
  ('5a000000-0000-4000-8000-0000000000d1', '5a000000-0000-4000-8000-000000000001', 'allweb-staging.nusagomail.workers.dev', 1),
  ('5a000000-0000-4000-8000-0000000000d2', '5a000000-0000-4000-8000-000000000001', 'ccr-1d6adfe8-3jv4zm-allweb.nusagomail.workers.dev', 0);

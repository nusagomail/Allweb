-- Data contoh untuk pengembangan lokal & tes E2E (BUKAN untuk staging/production).
-- Dua situs di dua hostname untuk membuktikan multi-tenant:
--   localhost          → Situs Demo A
--   situs-b.localhost  → Situs Demo B (bahasa default en)
-- Idempoten: aman dijalankan berulang (UPSERT, bukan REPLACE, agar konten tidak ikut terhapus
-- oleh ON DELETE CASCADE). Konten demo: content-local.sql (dihasilkan seed/content.ts).
-- Demo A: modul blog aktif. Demo B: tanpa blog (uji feature flag).
-- Live chat (ADR 0033): Demo A = chatbot + live chat (alih ke admin); Demo B = live chat saja + WhatsApp.
-- settings digabung (json_patch), bukan ditimpa: pengaturan lain (mis. email kontak) tetap utuh.
INSERT INTO sites (id, slug, name, theme_slug, default_locale, enabled_locales, status, modules, settings)
VALUES
  ('00000000-0000-4000-8000-00000000000a', 'demo-a', 'Situs Demo A', '_base', 'id', '["id","en"]', 'active', '{"blog":true,"tools":true,"ai":true,"livechat":true,"shop":true}', '{"seo":{"description":{"id":"Situs contoh platform Allweb: tips membuat website dan kabar terbaru.","en":"Demo site of the Allweb platform: website tips and news."},"organization":{"legalName":"PT Contoh Demo","address":"Jl. Contoh No. 1, Jakarta","telephone":"+62 21 0000 0000","email":"halo@example.com"}},"shop":{"payment":{"whatsapp":"6281234567890","bankTransfer":{"enabled":true,"accounts":[{"bank":"Bank Contoh","number":"123 456 7890","holder":"PT Contoh Demo"}],"hours":24},"cod":{"enabled":true}}}}'),
  ('00000000-0000-4000-8000-00000000000b', 'demo-b', 'Situs Demo B', 'samudra', 'en', '["en","id"]', 'active', '{"livechat":true}', '{"liveChat":{"whatsapp":"6281234567890"}}'),
  ('00000000-0000-4000-8000-00000000000c', 'demo-draft', 'Situs Draft', '_base', 'id', '["id"]', 'draft', '{}', '{}')
ON CONFLICT (id) DO UPDATE SET
  slug = excluded.slug, name = excluded.name, theme_slug = excluded.theme_slug,
  default_locale = excluded.default_locale, enabled_locales = excluded.enabled_locales,
  status = excluded.status, modules = excluded.modules,
  settings = json_patch(sites.settings, excluded.settings);

INSERT OR IGNORE INTO domains (id, site_id, hostname, is_primary)
VALUES
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 'localhost', 1),
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 'situs-b.localhost', 1),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000c', 'draft.localhost', 1);

-- Data contoh untuk pengembangan lokal & tes E2E (BUKAN untuk staging/production).
-- Dua situs di dua hostname untuk membuktikan multi-tenant:
--   localhost          → Situs Demo A
--   situs-b.localhost  → Situs Demo B (bahasa default en)
-- Idempoten: aman dijalankan berulang (UPSERT, bukan REPLACE, agar konten tidak ikut terhapus
-- oleh ON DELETE CASCADE). Konten demo: content-local.sql (dihasilkan seed/content.ts).
-- Demo A: modul blog aktif. Demo B: tanpa blog (uji feature flag).
INSERT INTO sites (id, slug, name, theme_slug, default_locale, enabled_locales, status, modules)
VALUES
  ('00000000-0000-4000-8000-00000000000a', 'demo-a', 'Situs Demo A', '_base', 'id', '["id","en"]', 'active', '{"blog":true}'),
  ('00000000-0000-4000-8000-00000000000b', 'demo-b', 'Situs Demo B', '_base', 'en', '["en","id"]', 'active', '{}'),
  ('00000000-0000-4000-8000-00000000000c', 'demo-draft', 'Situs Draft', '_base', 'id', '["id"]', 'draft', '{}')
ON CONFLICT (id) DO UPDATE SET
  slug = excluded.slug, name = excluded.name, theme_slug = excluded.theme_slug,
  default_locale = excluded.default_locale, enabled_locales = excluded.enabled_locales,
  status = excluded.status, modules = excluded.modules;

INSERT OR IGNORE INTO domains (id, site_id, hostname, is_primary)
VALUES
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 'localhost', 1),
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 'situs-b.localhost', 1),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000c', 'draft.localhost', 1);

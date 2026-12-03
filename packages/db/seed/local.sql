-- Data contoh untuk pengembangan lokal & tes E2E (BUKAN untuk staging/production).
-- Dua situs di dua hostname untuk membuktikan multi-tenant:
--   localhost          → Situs Demo A
--   situs-b.localhost  → Situs Demo B (bahasa default en)
-- Idempoten: aman dijalankan berulang.
INSERT OR REPLACE INTO sites (id, slug, name, theme_slug, default_locale, enabled_locales, status)
VALUES
  ('00000000-0000-4000-8000-00000000000a', 'demo-a', 'Situs Demo A', '_base', 'id', '["id","en"]', 'active'),
  ('00000000-0000-4000-8000-00000000000b', 'demo-b', 'Situs Demo B', '_base', 'en', '["en","id"]', 'active'),
  ('00000000-0000-4000-8000-00000000000c', 'demo-draft', 'Situs Draft', '_base', 'id', '["id"]', 'draft');

INSERT OR REPLACE INTO domains (id, site_id, hostname, is_primary)
VALUES
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', 'localhost', 1),
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', 'situs-b.localhost', 1),
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-00000000000c', 'draft.localhost', 1);

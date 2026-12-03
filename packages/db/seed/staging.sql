-- Data demo STAGING (D1 allweb-staging). Jangan dijalankan di production.
-- Hostname workers.dev staging & preview PR (branch sesi) → Situs Demo Staging.
-- Idempoten. Terapkan: npx wrangler d1 execute DB --remote --env staging --file ../../packages/db/seed/staging.sql
INSERT OR REPLACE INTO sites (id, slug, name, theme_slug, default_locale, enabled_locales, status)
VALUES ('5a000000-0000-4000-8000-000000000001', 'demo-staging', 'Situs Demo Staging', '_base', 'id', '["id","en"]', 'active');

INSERT OR REPLACE INTO domains (id, site_id, hostname, is_primary)
VALUES
  ('5a000000-0000-4000-8000-0000000000d1', '5a000000-0000-4000-8000-000000000001', 'allweb-staging.nusagomail.workers.dev', 1),
  ('5a000000-0000-4000-8000-0000000000d2', '5a000000-0000-4000-8000-000000000001', 'ccr-1d6adfe8-3jv4zm-allweb.nusagomail.workers.dev', 0);

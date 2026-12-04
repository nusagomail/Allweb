-- Contoh audit log untuk tes E2E admin (lokal saja).
-- Mulai bersih: aktivitas dari jalannya tes sebelumnya ikut dihapus (data lokal saja).
DELETE FROM audit_log;
INSERT INTO audit_log (id, actor, site_id, action, entity, entity_id, diff, created_at) VALUES
  ('e2e-audit-1', 'pemilik@example.com', NULL, 'site.create', 'site', '00000000-0000-4000-8000-00000000000a', '{}', 1790820000000),
  ('e2e-audit-2', 'pemilik@example.com', '00000000-0000-4000-8000-00000000000a', 'page.publish', 'page', 'demo-a-page-tentang', '{}', 1790823600000),
  ('e2e-audit-3', 'pemilik@example.com', '00000000-0000-4000-8000-00000000000b', 'site.update', 'site', '00000000-0000-4000-8000-00000000000b', '{}', 1790827200000);

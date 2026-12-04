-- Data contoh untuk tes E2E admin (lokal saja): audit log dan pesan kontak.
-- Mulai bersih: aktivitas dari jalannya tes sebelumnya ikut dihapus (data lokal saja).
DELETE FROM audit_log;
INSERT INTO audit_log (id, actor, site_id, action, entity, entity_id, diff, created_at) VALUES
  ('e2e-audit-1', 'pemilik@example.com', NULL, 'site.create', 'site', '00000000-0000-4000-8000-00000000000a', '{}', 1790820000000),
  ('e2e-audit-2', 'pemilik@example.com', '00000000-0000-4000-8000-00000000000a', 'page.publish', 'page', 'demo-a-page-tentang', '{}', 1790823600000),
  ('e2e-audit-3', 'pemilik@example.com', '00000000-0000-4000-8000-00000000000b', 'site.update', 'site', '00000000-0000-4000-8000-00000000000b', '{}', 1790827200000);

-- Pesan kontak contoh untuk tes inbox (satu per viewport supaya tes paralel tidak bentrok).
DELETE FROM contact_messages WHERE id LIKE 'e2e-msg-%';
INSERT INTO contact_messages (id, site_id, name, email, phone, message, meta, status, created_at) VALUES
  ('e2e-msg-mobile', '00000000-0000-4000-8000-00000000000a', 'Penguji mobile', 'mobile@example.com', '0812 0000 0001', 'Halo, saya ingin bertanya harga.
Baris kedua <script>alert(1)</script>', '{"locale":"id","page":"/kontak"}', 'new', 1790830000000),
  ('e2e-msg-tablet', '00000000-0000-4000-8000-00000000000a', 'Penguji tablet', 'tablet@example.com', NULL, 'Halo, saya ingin bertanya harga.
Baris kedua <script>alert(1)</script>', '{"locale":"id","page":"/kontak"}', 'new', 1790830001000),
  ('e2e-msg-desktop', '00000000-0000-4000-8000-00000000000a', 'Penguji desktop', 'desktop@example.com', NULL, 'Halo, saya ingin bertanya harga.
Baris kedua <script>alert(1)</script>', '{"locale":"en","page":"/en/contact"}', 'new', 1790830002000),
  ('e2e-msg-b', '00000000-0000-4000-8000-00000000000b', 'Pengunjung situs B', 'b@example.com', NULL, 'Pesan untuk situs B.', '{}', 'read', 1790830003000);

-- Situs buatan tes wizard dari jalannya tes sebelumnya (data lokal saja; domain & konten ikut terhapus).
DELETE FROM sites WHERE slug LIKE 'situs-uji-%';

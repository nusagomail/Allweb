# Progres

## Fase 0 — Setup
- [ ] 1. Setup skills: usulan ditulis di `docs/skills-inventory.md`, **menunggu persetujuan pemilik**
- [ ] 2. Monorepo
- [ ] 3. CLAUDE.md
- [ ] 4. Kerangka apps/web & apps/admin
- [ ] 5. Resource Cloudflare
- [ ] 6. packages/db
- [ ] 7. Testing
- [ ] 8. CI/CD
- [ ] 9. Review fase

## Keputusan pemilik (2026-12-03)
- Repo: `nusagomail/Allweb`.
- Islands & admin UI: **Svelte** (BLUEPRINT §16 no.1).
- Domain admin: `*.workers.dev` untuk Fase 0, `admin.<domain-utama>` di Fase 1 (§16 no.4).
- Paket Cloudflare Workers Paid disetujui.
- Alur kerja: satu PR per tugas dari branch sesi.
- Dark mode: CSS `prefers-color-scheme` + skrip kecil pembaca cookie (bukan render server), agar kompatibel dengan edge cache. Akan dicatat sebagai ADR.
- CSP berbasis hash (bukan nonce), agar kompatibel dengan edge cache. Akan dicatat sebagai ADR.
- Skill dipasang permanen di scope project (repo).

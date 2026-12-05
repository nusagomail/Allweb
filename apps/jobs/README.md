# apps/jobs

Worker latar belakang Allweb (BLUEPRINT §5). Saat ini hanya konsumen Queue **index konten untuk
chatbot** (ADR 0031): pesan `{ siteId, kind, id }` dari admin → muat konten yang tampil →
potong → embedding `@cf/baai/bge-m3` (AI Gateway) → Vectorize (`namespace = siteId`).

- Staging: Worker `allweb-jobs-staging`, deploy `npx wrangler deploy --env staging` (Workers Builds).
- Production: belum (butuh persetujuan pemilik).
- Tes: `pnpm --filter @allweb/jobs test` (tanpa Cloudflare; embedding & store palsu).

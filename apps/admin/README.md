# apps/admin

Worker dashboard admin, dilindungi Cloudflare Access (BLUEPRINT §12, ADR 0014). Astro SSR + adapter Cloudflare.

```sh
pnpm --filter @allweb/admin dev       # login dilewati di mode dev
pnpm --filter @allweb/admin build
pnpm --filter @allweb/admin test:e2e  # port 4330, login Access ditiru dengan kunci tes lokal
```

- `/`: semua situs + aktivitas terbaru. `/sites/<slug>/`: ringkasan & menu situs. `/activity`: audit log.
- Setiap perubahan data dari admin dicatat lewat `audit()` (`src/lib/audit.ts`).

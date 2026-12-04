import {
  INLINE_SCRIPT_HASHES,
  PAGE_CSP_DIRECTIVES,
  SCRIPT_SRC_RESOURCES,
  STYLE_SRC_RESOURCES,
} from '@allweb/core/security';
import cloudflare from '@astrojs/cloudflare';
import svelte from '@astrojs/svelte';
import { defineConfig } from 'astro/config';

// Unik per build: bagian kunci edge cache, supaya HTML lama (yang merujuk aset build
// sebelumnya) tidak tersaji lagi setelah deploy (ADR 0013).
const BUILD_ID = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// https://docs.astro.build/en/guides/integrations-guide/cloudflare/
export default defineConfig({
  output: 'server',
  adapter: cloudflare({
    // Gambar ditangani lewat R2 + Cloudflare image transformations (BLUEPRINT §3),
    // jadi binding Images otomatis tidak dipakai/di-provision.
    imageService: 'passthrough',
    // Data lokal (D1/KV/R2) dipakai bersama apps/web & apps/admin: perubahan dari admin
    // langsung terlihat di situs lokal, dan pratinjau draf bisa diuji (ADR 0015).
    persistState: { path: '../../.wrangler/state' },
  }),
  // Sesi Astro tidak dipakai; mencegah KV SESSION di-provision otomatis saat deploy.
  session: false,
  integrations: [svelte()],
  // Tidak ada halaman Markdown; Shiki (gaya inline) bentrok dengan CSP.
  markdown: { syntaxHighlight: false },
  vite: { define: { __BUILD_ID__: JSON.stringify(BUILD_ID) } },
  security: {
    // CSP berbasis hash lewat <meta> (ADR 0003, 0012). Header tambahan: src/middleware.ts.
    csp: {
      directives: [...PAGE_CSP_DIRECTIVES],
      scriptDirective: {
        resources: [...SCRIPT_SRC_RESOURCES],
        hashes: [...INLINE_SCRIPT_HASHES],
      },
      styleDirective: { resources: [...STYLE_SRC_RESOURCES] },
    },
  },
});

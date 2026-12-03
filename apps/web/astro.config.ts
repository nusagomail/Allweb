import {
  INLINE_SCRIPT_HASHES,
  PAGE_CSP_DIRECTIVES,
  SCRIPT_SRC_RESOURCES,
  STYLE_SRC_RESOURCES,
} from '@allweb/core/security';
import cloudflare from '@astrojs/cloudflare';
import svelte from '@astrojs/svelte';
import { defineConfig } from 'astro/config';

// https://docs.astro.build/en/guides/integrations-guide/cloudflare/
export default defineConfig({
  output: 'server',
  adapter: cloudflare({
    // Gambar ditangani lewat R2 + Cloudflare image transformations (BLUEPRINT §3),
    // jadi binding Images otomatis tidak dipakai/di-provision.
    imageService: 'passthrough',
  }),
  // Sesi Astro tidak dipakai; mencegah KV SESSION di-provision otomatis saat deploy.
  session: false,
  integrations: [svelte()],
  // Tidak ada halaman Markdown; Shiki (gaya inline) bentrok dengan CSP.
  markdown: { syntaxHighlight: false },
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

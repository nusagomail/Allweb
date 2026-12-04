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
  markdown: { syntaxHighlight: false },
  security: {
    // CSP berbasis hash (ADR 0012, 0014). Admin hanya memuat sumber dari origin sendiri.
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
      scriptDirective: { resources: ["'self'"] },
      styleDirective: { resources: ["'self'"] },
    },
  },
});

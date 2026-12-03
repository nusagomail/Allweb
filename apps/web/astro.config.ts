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
});

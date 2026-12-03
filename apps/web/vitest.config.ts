/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

// Memakai konfigurasi Vite milik Astro supaya file .svelte/.astro ikut dikompilasi.
export default getViteConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});

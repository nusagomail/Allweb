import { defineConfig } from 'drizzle-kit';

// Hanya untuk `drizzle-kit generate`. Migrasi diterapkan dengan
// `wrangler d1 migrations apply` (lihat README paket ini).
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/schema/index.ts',
  out: './migrations',
});

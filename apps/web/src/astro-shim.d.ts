// Hanya untuk ESLint (type-aware), yang tidak memahami file .astro. `astro check` tetap memakai
// tipe asli komponen (deklarasi wildcard diabaikan bila modul bisa di-resolve).
declare module '*.astro' {
  import type { AstroComponentFactory } from 'astro/runtime/server/index.js';
  const Component: AstroComponentFactory;
  export default Component;
}

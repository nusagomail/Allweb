import type { Locale, ResolvedSite } from '@allweb/core';

declare global {
  /** ID unik per build (astro.config.ts → vite.define), bagian kunci edge cache (ADR 0013). */
  const __BUILD_ID__: string;

  namespace App {
    interface Locals {
      /** Situs pemilik hostname request (diisi tenant resolver di middleware). */
      site: ResolvedSite;
      /** Versi konten situs; bagian dari cache key HTML (BLUEPRINT §5). */
      contentVersion: number;
      /** Bahasa halaman ini (dari prefix path atau bahasa default situs). */
      locale: Locale;
      /** Path tanpa prefix bahasa, selalu diawali '/'. */
      path: string;
      /** Widget chatbot tampil (modul AI situs menyala & layanan tersedia, ADR 0032). */
      chat: boolean;
      /** Live chat tampil (modul `livechat` menyala & layanan aktif, ADR 0033); `null` = tidak. */
      liveChat: { whatsapp: string | null } | null;
    }
  }
}

import type { Locale, ResolvedSite } from '@allweb/core';

declare global {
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
    }
  }
}
